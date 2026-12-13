# Ubuntuのセットアップ

MacからWindows App（RDP）でUbuntuに接続して使うときの設定です。Ubuntu 24.04（GNOME、Wayland）のリモートログインで確認しています。

| 内容 | 動作 |
| --- | --- |
| 日本語入力の切り替え | Macの左Cmd単押し・英数キーでオフ、右Cmd単押し・かなキーでオン |
| Claudeデスクトップアプリ | Enterで改行、Ctrl+Enter（MacではCmd+Enter）で送信 |
| 変換中のEnter | Enterで確定（送信や改行にならない） |

Mac側では、[Windows App用のKarabiner設定](karabiner-windows-app.md)の次のルールを有効にしておきます。Windowsへの接続と同じルールをそのまま使います。

- `Windows App: Cmd to Ctrl (disabled while using Synergy)`（`remote-windows-keybind.json`）
- `Windows App: Cmd tap and Eisu/Kana IME off/on (v1: PowerToys Ctrl+Shift+9/0)`（`remote-ime.json`）

## AIを使ったセットアップ（おすすめ）

1. Gitを入れ、このリポジトリをcloneします。

   ```bash
   sudo apt install git
   git clone <このリポジトリのURL>
   ```

2. Claudeのデスクトップアプリ（Codeタブ）か、Claude Code（CLI）でリポジトリのフォルダを開き、次のように頼みます。

   ```text
   Ubuntuなので、InputHelperのセットアップをお願いします
   ```

   リポジトリ内のスキル `.claude/skills/ubuntu-setup` が使われ、現状確認 → スクリプト実行 → 確認 → ログインし直しと動作確認の案内の順に進みます。`/ubuntu-setup` と入力して直接呼び出すこともできます。

3. `sudo` のコマンドを頼まれたら、「端末」アプリで実行してパスワードを入力します。
4. 案内に従ってログインし直し、[動作確認](#動作確認)をします。

## スクリプトで直接セットアップする

Mozc（`ibus-mozc`）が入っていない場合は、Ubuntuの「端末」アプリで先に入れます。

```bash
sudo apt install ibus-mozc
```

リポジトリのルートで次を実行します。何度実行しても問題ありません。

```bash
bash linux/setup/setup-ubuntu.sh
```

最後に「ログインし直すと動き始めます」と表示されたら、一度ログアウトして接続し直します（右上のメニュー → 電源ボタン → ログアウト）。拡張機能は、GNOMEにログインしたときにだけ読み込まれるためです。開いているアプリは閉じるので、作業を保存してからログアウトしてください。

スクリプトが行うこと:

| 内容 | 詳細 |
| --- | --- |
| Mozcのキー設定 | `linux/mozc/keymap.txt` をMozcの設定（`~/.config/mozc/config1.db`。古い `~/.mozc` があればそちら）に書き込み、Mozcを起動し直す。キー設定以外のMozcの設定は変更しない。変更前の設定は `config1.db.bak-日時` として残す |
| 入力ソース | Mozcだけにする（英語の入力ソースを外す）。英字はMozcの直接入力で打つ。変更前の値と、元に戻すコマンドを表示する |
| GNOME拡張機能 | `linux/gnome-extension/claude-enter-newline@inputhelper.local` を `~/.local/share/gnome-shell/extensions/` にコピーして有効にする |

## 日本語入力の切り替え

MacのKarabinerは、Windows Appが前面のとき、左Cmd単押し・英数キーでCtrl+Shift+9を、右Cmd単押し・かなキーでCtrl+Shift+0を送ります。`linux/mozc/keymap.txt` は、Windows用の `google-ime/keymap-windows.txt` をもとに、次のエントリを追加したものです。

| モード | 入力キー | コマンド |
| --- | --- | --- |
| 変換前入力中・変換中・サジェスト表示中・予測変換中・入力文字なし | Ctrl Shift ( | IMEを無効化 |
| 直接入力・変換前入力中・変換中・サジェスト表示中・予測変換中・入力文字なし | Ctrl Shift ) | IMEを有効化 |

UbuntuのMozcでは、Ctrl+Shift+9・Ctrl+Shift+0は数字ではなく、記号の `(`・`)` として届きます。そのため、キー設定にも `(`・`)` で書いています。これは英語配列の場合で、日本語配列では記号の位置が違うため、セットアップスクリプトは入力ソースに英語(US)以外の配列があると何も変えずに止まります。

すでに英字（直接入力）のときに左Cmdを単押しすると、Ctrl+Shift+9はMozcで止まらず、そのままアプリに届きます。MozcのキーマップにはIMEオフ中のキーを受け止める設定がないためです。ふつうのアプリではこのキーに機能が割り当てられていないので、何も起きません。

キー設定を変えるときは、`linux/mozc/keymap.txt` を編集して `python3 linux/mozc/apply_keymap.py` を実行します。キー設定を書き込んだあとは、Mozcを起動し直さないと、直接入力からオンに戻すキーが反映されません。スクリプトは起動し直しまで行います。

## ClaudeでEnterを改行にする

GNOME拡張機能 `Claude Enter Newline` は、Claudeデスクトップアプリ（`com.anthropic.Claude`）が前面のとき、次のようにキーを変換します。ほかのアプリでは何もしません。

| 押すキー | Claudeに届くキー | 結果 |
| --- | --- | --- |
| Enter | Shift+Enter | 改行（変換中は確定） |
| Ctrl+Enter | Enter（Ctrlを離したときに送る） | 送信（変換中は確定） |
| Shift+Enter | そのまま | 改行 |

Ctrl+Enterの送信は、Ctrlを離した時点で行われます。Ctrlを5秒以上押し続けた場合や、Ctrlを離す前にほかのウィンドウが前面になった場合は送信しません。送信した直後の0.15秒ほどは、テンキーのEnterが変換されずにそのまま届きます（Macのキーボードで使う場合は関係ありません）。

### 仕組み

RDPで届くキーは、GNOMEの内部に直接入力されます。そのため、Windows版のAutoHotkeyのように入力デバイスを読み取るツール（xremap、keydなど）では変換できません。そこで、GNOME Shellの拡張機能の中でキーを横取りし、仮想キーボードから変換後のキーを送っています。

- Claudeが前面の間だけ、Enter・Ctrl+Enter（テンキーのEnterを含む）をGNOMEのショートカットとして取ります。
- 変換後に送るEnterは、押されたキーとは別のキーにします。Enterを押したときはテンキーのEnter（KP_Enter）を送り、テンキーのEnterを押したときは通常のEnterを送ります。押されたままのキーを仮想キーボードから押すと、GNOMEが二重押しとして捨ててしまうためです。アプリもMozcも、テンキーのEnterを通常のEnterと同じに扱います。
- 仮想キーボードからは、Macから届いているCtrlを離せません。そのためCtrl+Enterでは、Ctrlが離されるのを待ってからEnterを送ります。

変換中にEnterを押すと、IMEにはShift+Enterが届きます。そのため、Mozcのキー設定でShift+Enterを確定にしています（`keymap-windows.txt` と同じエントリ）。

### 拡張機能を更新するとき

`extension.js` を変えたら、`bash linux/setup/setup-ubuntu.sh` を実行してからログインし直します。GNOMEは一度読み込んだ拡張機能を、ログアウトするまで読み直しません。

### うまく動かないとき

拡張機能は、前面のウィンドウが変わるたびに、そのウィンドウの情報をログに書きます。

```bash
journalctl --user -b -g claude-enter-newline
```

Claudeを前面にしたときの行が `target=true` になっていなければ、Claudeを見分けられていません。その行の `wm_class` の値を `extension.js` の `TARGET_APP_IDS` に小文字で追加してください。拡張機能が有効かどうかは `gnome-extensions info claude-enter-newline@inputhelper.local` で確認できます（状態が `ACTIVE` なら動いています）。`INITIALIZED` のままなら、`gsettings get org.gnome.shell disabled-extensions` に入っていないか確認し、入っていれば `bash linux/setup/setup-ubuntu.sh` を実行し直します。

## 動作確認

1. 端末など、Claude以外のアプリで左Cmd・右Cmdを単押しし、英字と日本語が切り替わることを確認します。同じキーを続けて押しても、英字・日本語の状態が変わらないことも確認します。
2. Claudeで英字を入力してEnterを押し、改行されることを確認します。Cmd+Enterで送信されることも確認します。
3. Claudeでひらがなを入力した直後と、スペースで変換した後のそれぞれでEnterを押し、確定できることを確認します。確定後のEnterで改行されることも確認します。
4. Claude以外のアプリ（端末など）で、Enterが通常どおり動くことを確認します。

## 元に戻す

- 拡張機能: `gnome-extensions disable claude-enter-newline@inputhelper.local` で止めます。すぐに止まり、ClaudeのEnterは通常の動作（送信）に戻ります。止めると「有効な拡張機能」の一覧（`enabled-extensions`）から外れ、「無効にした拡張機能」の一覧（`disabled-extensions`）に入ります。無効の一覧は有効の一覧より優先されるので、また使うときは `bash linux/setup/setup-ubuntu.sh` を実行して、両方の一覧を直します。消す場合は `~/.local/share/gnome-shell/extensions/claude-enter-newline@inputhelper.local` を削除します。
- Mozcのキー設定: `~/.config/mozc/config1.db.bak-日時` を `config1.db` に戻します（バックアップがない場合は `config1.db` を削除すると初期設定に戻ります）。そのあと、ログインし直すか `pkill -x mozc_server; pkill -f /ibus-engine-mozc; ibus engine mozc-jp` を実行します。
- 入力ソース: セットアップ時に表示された `gsettings set ...` のコマンドを実行します。
