#!/usr/bin/env bash
# UbuntuにInputHelperの設定を入れる（何度実行してもよい）。
#
# 1. Mozcのキー設定（linux/mozc/keymap.txt）を書き込む
# 2. 入力ソースをMozcだけにする
# 3. GNOME拡張機能「Claude Enter Newline」を入れて有効にする（反映は次回ログインから）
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

step "Mozcのキー設定"
python3 -I "$ROOT/linux/mozc/apply_keymap.py"

step "入力ソース"
current="$(gsettings get org.gnome.desktop.input-sources sources)"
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
raw = get("enabled-extensions").removeprefix("@as ")
enabled = ast.literal_eval(raw)
if uuid not in enabled:
    enabled.append(uuid)
    subprocess.run(["gsettings", "set", "org.gnome.shell", "enabled-extensions", str(enabled)], check=True)
    print("拡張機能を有効にしました。")
else:
    print("拡張機能は有効になっています。")
if get("disable-user-extensions") == "true":
    subprocess.run(["gsettings", "set", "org.gnome.shell", "disable-user-extensions", "false"], check=True)
    print("ユーザーの拡張機能を使えるようにしました。")
EOF

state="$(gnome-extensions info "$UUID" 2>/dev/null | sed -n 's/^ *\(State\|状態\): *//p' || true)"
if [ "$state" = "ACTIVE" ] && [ "$changed" = 0 ]; then
  echo "拡張機能は動いています。"
else
  echo
  echo "拡張機能は、一度ログアウトしてログインし直すと動き始めます。"
fi
