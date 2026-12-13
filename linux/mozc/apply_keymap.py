#!/usr/bin/env python3
"""MozcのキーマップをカスタムにしてキーマップファイルのTSVを書き込む。

Mozcの設定（~/.config/mozc/config1.db）はシリアライズされたprotobufなので、
キーマップに関するフィールドだけを差し替え、ほかの設定はそのまま残す。

  session_keymap      = 41（enum、CUSTOM = 0）
  custom_keymap_table = 42（bytes、キーマップのTSV）

使い方: python3 linux/mozc/apply_keymap.py [keymap.txt]
書き込み後にMozcを起動し直すので、すぐに新しい設定が使われる。
"""

import os
import shutil
import subprocess
import sys
import time
from pathlib import Path

FIELD_SESSION_KEYMAP = 41
FIELD_CUSTOM_KEYMAP_TABLE = 42
KEYMAP_CUSTOM = 0


def mozc_profile_dir() -> Path:
    """Mozcの設定の置き場所。Mozcと同じく、古い ~/.mozc があればそちらを使う。"""
    legacy = Path.home() / ".mozc"
    if legacy.is_dir():
        return legacy
    return Path(os.environ.get("XDG_CONFIG_HOME") or Path.home() / ".config") / "mozc"


CONFIG_DIR = mozc_profile_dir()
CONFIG_FILE = CONFIG_DIR / "config1.db"
DEFAULT_KEYMAP = Path(__file__).resolve().parent / "keymap.txt"


def encode_varint(value: int) -> bytes:
    out = bytearray()
    while True:
        byte = value & 0x7F
        value >>= 7
        if value:
            out.append(byte | 0x80)
        else:
            out.append(byte)
            return bytes(out)


def decode_varint(data: bytes, pos: int) -> tuple[int, int]:
    result = 0
    shift = 0
    while True:
        if pos >= len(data):
            raise ValueError("varintが途中で終わっています")
        byte = data[pos]
        pos += 1
        result |= (byte & 0x7F) << shift
        if not byte & 0x80:
            return result, pos
        shift += 7


def split_fields(data: bytes) -> list[tuple[int, bytes]]:
    """トップレベルのフィールドを (フィールド番号, そのフィールドの生バイト列) に分ける。"""
    fields = []
    pos = 0
    while pos < len(data):
        start = pos
        tag, pos = decode_varint(data, pos)
        number, wire_type = tag >> 3, tag & 7
        if wire_type == 0:
            _, pos = decode_varint(data, pos)
        elif wire_type == 1:
            pos += 8
        elif wire_type == 2:
            length, pos = decode_varint(data, pos)
            pos += length
        elif wire_type == 5:
            pos += 4
        else:
            raise ValueError(f"未対応のwire type {wire_type}（フィールド {number}）")
        if pos > len(data):
            raise ValueError("フィールドが途中で終わっています")
        fields.append((number, data[start:pos]))
    return fields


def build_config(old: bytes, keymap: bytes) -> bytes:
    kept = [
        raw
        for number, raw in split_fields(old)
        if number not in (FIELD_SESSION_KEYMAP, FIELD_CUSTOM_KEYMAP_TABLE)
    ]
    new = encode_varint(FIELD_SESSION_KEYMAP << 3 | 0) + encode_varint(KEYMAP_CUSTOM)
    new += encode_varint(FIELD_CUSTOM_KEYMAP_TABLE << 3 | 2) + encode_varint(len(keymap)) + keymap
    return b"".join(kept) + new


def read_keymap(path: Path) -> bytes:
    lines = path.read_text(encoding="utf-8").replace("\r\n", "\n").splitlines()
    if not lines or lines[0].split("\t") != ["status", "key", "command"]:
        raise ValueError(f"{path} の1行目が 'status\\tkey\\tcommand' ではありません")
    for number, line in enumerate(lines[1:], start=2):
        if line and len(line.split("\t")) != 3:
            raise ValueError(f"{path}:{number} がタブ区切りの3列になっていません")
    return ("\n".join(lines) + "\n").encode("utf-8")


def main() -> int:
    keymap_path = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_KEYMAP
    keymap = read_keymap(keymap_path)

    CONFIG_DIR.mkdir(mode=0o700, parents=True, exist_ok=True)
    old = CONFIG_FILE.read_bytes() if CONFIG_FILE.exists() else b""
    new = build_config(old, keymap)
    if new == old:
        print("Mozcのキーマップは最新です。")
        return 0

    if old:
        backup = CONFIG_FILE.with_name(f"config1.db.bak-{time.strftime('%Y%m%d-%H%M%S')}")
        shutil.copy2(CONFIG_FILE, backup)
        print(f"元の設定を {backup} に保存しました。")
    tmp = CONFIG_FILE.with_suffix(".db.tmp")
    tmp.write_bytes(new)
    os.replace(tmp, CONFIG_FILE)
    print(f"{keymap_path.name} をMozcのキーマップ（{CONFIG_FILE}）に書き込みました。")

    restart_mozc()
    return 0


def restart_mozc() -> None:
    """mozc_serverとibus-engine-mozcを起動し直して、新しい設定を読ませる。

    IMEオフ（直接入力）中にどのキーでオンにするかはibus-engine-mozcが起動時に覚えるため、
    mozc_serverだけでなくエンジンも起動し直す必要がある。
    """
    # ibusの今のエンジンがMozcのときだけ、止めたあとにMozcへ戻す（ほかの入力方式に切り替えない）。
    current = ""
    if shutil.which("ibus"):
        current = subprocess.run(["ibus", "engine"], check=False,
                                 capture_output=True, text=True).stdout.strip()
    subprocess.run(["pkill", "-x", "mozc_server"], check=False)
    engine = subprocess.run(["pkill", "-f", "/ibus-engine-mozc"], check=False)
    if engine.returncode == 0 and current == "mozc-jp":
        time.sleep(1)
        subprocess.run(["ibus", "engine", "mozc-jp"], check=False)
    print("Mozcを起動し直しました。")


if __name__ == "__main__":
    sys.exit(main())
