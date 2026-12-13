---
name: ubuntu-setup
description: Ubuntu（GNOME）にInputHelperのUbuntu側設定（MozcのIME切替とShift+Enter確定のキー設定、ClaudeアプリでEnterを改行にするGNOME拡張機能）を導入する。「新しいUbuntuのセットアップ」「Ubuntuの設定を入れて」「LinuxでInputHelperをインストール」などと頼まれたときに使う。
---

# InputHelper Ubuntuセットアップ

UbuntuでこのリポジトリのUbuntu側設定を導入し、ユーザーが行う作業を案内する。MacからWindows App（RDP）でUbuntuに接続して使う前提の設定。やり取りは日本語で行い、Ubuntuに慣れていない人にも分かるように説明する。

## 1. 現状確認

1. `README.md` と `docs/ubuntu-setup.md` を読み、ドキュメントの更新で手順が変わっていないか確認する。手順が変わっていれば、そちらを優先し、`linux/setup/setup-ubuntu.sh` とこのスキルも合わせて直す。
2. 次を確認してユーザーに一覧で伝える。

   ```bash
   cat /etc/os-release | head -2
   echo "$XDG_CURRENT_DESKTOP $XDG_SESSION_TYPE"      # GNOME と wayland が前提
   dpkg -s ibus-mozc >/dev/null 2>&1 && echo "ibus-mozc あり" || echo "ibus-mozc なし"
   gsettings get org.gnome.desktop.input-sources sources
   gnome-extensions info claude-enter-newline@inputhelper.local 2>/dev/null | grep -E 'State|状態'
   ls /usr/share/applications | grep -i claude          # Claudeデスクトップアプリ
   ```

3. どうやって操作しているか（MacからWindows Appで接続、直接つないだキーボードなど）が分からなければ、ユーザーに聞く。この設定はMacのKarabinerの `Windows App` 用ルール（Cmd→Ctrl、Cmd単押しでCtrl+Shift+9/0）を前提にしている。直接つないだキーボードで使う場合はIME切替のキーが合わないので、ユーザーと相談して `linux/mozc/keymap.txt` を見直す。
4. GNOMEでない場合（KDEなど）は拡張機能が使えないので、そう伝えて止まる。

## 2. 自動セットアップ

`ibus-mozc` が入っていなければ、ユーザーに「端末」アプリで次を実行してもらう（パスワードの入力が必要なので、Claudeは実行しない）。

```bash
sudo apt install ibus-mozc
```

そのあと、リポジトリのルートで実行する。何度実行してもよい。

```bash
bash linux/setup/setup-ubuntu.sh
```

- 入力ソースを変えた場合、スクリプトは変更前の値と元に戻すコマンドを表示する。ユーザーにそのまま伝える。
- 入力ソースに英語(US)以外の配列（日本語配列の `('xkb', 'jp')` など）があると、スクリプトは何も変えずに止まる。キー設定が英語配列を前提にしているため。どのキーボードで、どの配列で使いたいかをユーザーに確認し、英語配列でよければ入力ソースを英語(US)とMozcにしてから実行し直す。日本語配列で使う場合は `linux/mozc/keymap.txt` の `Ctrl Shift (`・`Ctrl Shift )` の見直しが必要なので、実際に届くキーを確かめながら直す。
- 途中で失敗したら、原因を直してもう一度実行してよい。

## 3. 結果の確認

```bash
gsettings get org.gnome.desktop.input-sources sources   # [('ibus', 'mozc-jp')]
gsettings get org.gnome.shell enabled-extensions         # claude-enter-newline@inputhelper.local を含む
ls ~/.local/share/gnome-shell/extensions/claude-enter-newline@inputhelper.local
```

Mozcのキー設定はすぐに効く。Claude以外のアプリで、左Cmd単押しで英字、右Cmd単押しで日本語になるかをユーザーに試してもらう。

## 4. ログインし直しと動作確認

拡張機能はGNOMEへのログイン時にしか読み込まれない。スクリプトが「ログインし直すと動き始めます」と表示したら、ユーザーに次を案内する。

1. 開いている作業を保存する。
2. 右上のメニュー → 電源ボタン → ログアウトし、Windows Appで接続し直す。Claudeアプリも閉じるが、開き直せばこの会話を続けられることを伝える。
3. Claudeで、英字入力後のEnterで改行、Cmd+Enterで送信、ひらがな入力直後・スペースで変換した後のEnterで確定できるかを試す（`docs/ubuntu-setup.md` の「動作確認」）。

戻ってきたら、拡張機能が動いていてClaudeを見分けられているか確認する。

```bash
gnome-extensions info claude-enter-newline@inputhelper.local | grep -E 'State|状態'   # ACTIVE
journalctl --user -b -g claude-enter-newline --no-pager | tail -5
```

Claudeを前面にしたときの行が `target=true` になっていなければ、その行の `wm_class` を `extension.js` の `TARGET_APP_IDS` に小文字で足し、スクリプトを実行してもう一度ログインし直してもらう。

## 注意

- `gnome-extensions disable` で止めると `org.gnome.shell disabled-extensions` に入り、`enabled-extensions` より優先される。状態が `INITIALIZED` のまま動かないときはここを確認する。スクリプトはこの一覧から外している。
- `gnome-extensions enable` は、まだ読み込まれていない拡張機能には使えない。スクリプトは `org.gnome.shell enabled-extensions` に直接足している。この設定を書き換えるときは、既存の値を読んでから足す（丸ごと上書きしない）。
- `dbus-run-session` で別のGNOME Shellを動かしてテストする場合でも、dconfの書き込みは本物のユーザー設定に届く（`XDG_CONFIG_HOME` を変えても分けられない）。テスト用に `dconf write` や `gsettings set`、`gnome-extensions enable/disable` をしない。
- RDPのキー入力はevdevを通らないので、xremap・keyd・input-remapperなどでは変換できない。Enterの変換はGNOME拡張機能で行う。
- 仮想キーボードから、押されたままのキーと同じキーを押すと、GNOMEが二重押しとして捨てる。拡張機能はReturnの代わりにKP_Enterを送っている。
- Mozcのキー設定（`~/.config/mozc/config1.db`）はprotobufで、`linux/mozc/apply_keymap.py` がキーマップのフィールド（41・42）だけを差し替える。書き込んだあとは `ibus-engine-mozc` も起動し直さないと、直接入力からオンに戻すキーが反映されない（スクリプトは起動し直す）。
- Mozcには、Ctrl+Shift+9・Ctrl+Shift+0が `Ctrl Shift (`・`Ctrl Shift )` として届く（英語配列の場合）。
- リポジトリに変更をコミットするときは、`CLAUDE.md` のプライバシーのルールに従い、ユーザー名を含むパスやIPアドレスなどを入れない。
