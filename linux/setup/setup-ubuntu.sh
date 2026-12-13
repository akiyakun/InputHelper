#!/usr/bin/env bash
# UbuntuにInputHelperの設定を入れる（何度実行してもよい）。
#
# 1. Mozcのキー設定（linux/mozc/keymap.txt）を書き込む
# 2. 入力ソースをMozcだけにする
# 3. GNOME拡張機能「Claude Enter Newline」を入れて有効にする（初めて入れたときと更新したときは、次回ログインから動く）
#
# 使い方: リポジトリのルートで bash linux/setup/setup-ubuntu.sh
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
UUID="claude-enter-newline@inputhelper.local"
EXT_SRC="$ROOT/linux/gnome-extension/$UUID"
EXT_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/gnome-shell/extensions/$UUID"
MOZC_SOURCE="('ibus', 'mozc-jp')"

step() { printf '\n== %s\n' "$1"; }

case "${XDG_CURRENT_DESKTOP:-}" in
  *GNOME*) ;;
  *)
    echo "GNOMEのデスクトップで実行してください（XDG_CURRENT_DESKTOP=${XDG_CURRENT_DESKTOP:-未設定}）。" >&2
    exit 1
    ;;
esac

if ! dpkg -s ibus-mozc >/dev/null 2>&1; then
  echo "Mozc（ibus-mozc）が入っていません。次を実行してから、もう一度このスクリプトを実行してください。" >&2
  echo "  sudo apt install ibus-mozc" >&2
  exit 1
fi

# linux/mozc/keymap.txt は、Ctrl+Shift+9/0が英語配列の「(」「)」として届く前提で書いている。
# 日本語配列（jp）などでは記号の位置が違い、IMEのオン・オフが効かないか逆になるため、何も変えずに止める。
current="$(gsettings get org.gnome.desktop.input-sources sources)"
other_layouts="$(grep -oE "\('xkb', '[^']+'\)" <<<"$current" | grep -vF "('xkb', 'us')" || true)"
if [ -n "$other_layouts" ]; then
  echo "入力ソースに英語(US)以外のキーボード配列があります: $(echo $other_layouts)" >&2
  echo "Mozcのキー設定は英語配列を前提にしているため、何も変更せずに終了します。" >&2
  echo "英語配列で使う場合は、設定 → キーボード → 入力ソースで英語(US)とMozcだけにしてから、もう一度実行してください。" >&2
  exit 1
fi

step "Mozcのキー設定"
python3 -I "$ROOT/linux/mozc/apply_keymap.py"

step "入力ソース"
if [ "$current" = "[$MOZC_SOURCE]" ]; then
  echo "入力ソースはMozcだけになっています。"
else
  echo "変更前: $current"
  gsettings set org.gnome.desktop.input-sources sources "[$MOZC_SOURCE]"
  echo "入力ソースをMozcだけにしました。元に戻すときは次を実行します。"
  echo "  gsettings set org.gnome.desktop.input-sources sources \"$current\""
fi

step "GNOME拡張機能 Claude Enter Newline"
mkdir -p "$EXT_DIR"
changed=0
for file in metadata.json extension.js; do
  if ! cmp -s "$EXT_SRC/$file" "$EXT_DIR/$file"; then
    cp "$EXT_SRC/$file" "$EXT_DIR/$file"
    changed=1
  fi
done
if [ "$changed" = 1 ]; then
  echo "$EXT_DIR に入れました。"
else
  echo "最新の版が入っています。"
fi

# まだ読み込まれていない拡張機能は gnome-extensions enable で有効にできないため、設定に直接足す。
python3 -I - "$UUID" <<'EOF'
import ast, subprocess, sys
uuid = sys.argv[1]
def get(key):
    out = subprocess.run(["gsettings", "get", "org.gnome.shell", key],
                         check=True, capture_output=True, text=True).stdout.strip()
    return out
def get_list(key):
    return ast.literal_eval(get(key).removeprefix("@as "))
def set_list(key, value):
    subprocess.run(["gsettings", "set", "org.gnome.shell", key, str(value)], check=True)
# gnome-extensions disable で止めると disabled-extensions に入り、enabled-extensions より優先される。
# 残っていると、次のログインから拡張機能が動かないので外す。
disabled = get_list("disabled-extensions")
if uuid in disabled:
    set_list("disabled-extensions", [e for e in disabled if e != uuid])
    print("無効にした拡張機能の一覧から外しました。")
enabled = get_list("enabled-extensions")
if uuid not in enabled:
    enabled.append(uuid)
    set_list("enabled-extensions", enabled)
    print("拡張機能を有効にしました。")
else:
    print("拡張機能は有効になっています。")
if get("disable-user-extensions") == "true":
    subprocess.run(["gsettings", "set", "org.gnome.shell", "disable-user-extensions", "false"], check=True)
    print("ユーザーの拡張機能を使えるようにしました。")
EOF

extension_state() {
  gnome-extensions info "$UUID" 2>/dev/null | sed -n 's/^ *\(State\|状態\): *//p' || true
}
# 設定を変えた直後は、GNOME Shellが拡張機能を有効にし終えるまで少しかかるので、数秒だけ待つ。
state="$(extension_state)"
for _ in 1 2 3 4 5 6 7 8 9 10; do
  case "$state" in INITIALIZED|INACTIVE) ;; *) break ;; esac
  sleep 0.3
  state="$(extension_state)"
done
if [ "$state" = "ACTIVE" ] && [ "$changed" = 0 ]; then
  echo "拡張機能は動いています。"
elif [ "$state" = "ACTIVE" ]; then
  echo
  echo "拡張機能を更新しました。新しい版は、一度ログアウトしてログインし直すと使われます。"
else
  echo
  echo "拡張機能は、一度ログアウトしてログインし直すと動き始めます。"
fi
