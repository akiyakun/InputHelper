# Chrome拡張 CustomEnter

ブラウザ版のチャットサービス（Claude・ChatGPT・Slack・Discord）で、Enterで誤送信しないようにするChrome拡張です。ソースは `chrome-extensions/` にあります。

| サイト | スクリプト | 動作 |
| --- | --- | --- |
| Claude（`https://claude.ai/*`） | `claude.js` | Enterで改行、Ctrl+Enterで送信 |
| ChatGPT（`https://chatgpt.com/*`） | `chatgpt.js` | Enterで改行、Ctrl+Enterで送信 |
| Slack（`https://app.slack.com/*`） | `slack.js` | Ctrl+Enterで送信（Enterはサイト側の設定に従う） |
| Discord（`https://discord.com/*`） | `discord.js` | Enterによる送信を止める（Shift+Enterの改行はそのまま） |

デスクトップ版のClaude・Codexは[Karabinerの設定](karabiner-enter-newline.md)で対応します。

## インストール

1. Chromeで `chrome://extensions` を開き、右上の「デベロッパー モード」をONにします。
2. 「パッケージ化されていない拡張機能を読み込む」から `chrome-extensions` フォルダを選択します。
3. スクリプトを変更した場合は、拡張機能の更新ボタンを押してから対象サイトを再読み込みしてください。

## 各サイトの動作

### Claude

- 入力欄（ProseMirrorのcontenteditable）でのEnterを横取りし、Shift+Enterとして入力欄へ送り直して改行します。エディタが処理しなかった場合は直接改行を挿入します。
- Ctrl+Enterで送信ボタン（`aria-label` が「Send message」「メッセージを送信」など）をクリックします。押すのは入力中の欄と同じ入力エリアの送信ボタンだけで、別の入力欄の送信ボタンは押しません。送信ボタンが無効なときは何もしません。
- 送信ボタンが見つからない場合（サイトのDOM変更など）は、修飾キーなしのEnterを入力欄へ送ってClaude側の送信処理に任せます。回答生成中（停止ボタンがあるとき）は何もしません。
- IMEの変換確定Enterはそのまま確定に使われ、送信されません。
- Shift・Alt・Cmd（Meta）を押したEnterは変更しません。
- ページの読み込み時、コンソールに `[CustomEnter] Claude handler loaded (1.4.1)` と表示されます。

### ChatGPT

- 入力欄（`#prompt-textarea`、`#mobile-composer-prompt`、またはcomposer内のtextarea・contenteditable）でのEnterを横取りし、Shift+Enterとして入力欄へ送り直して改行します。エディタが処理しなかった場合は直接改行を挿入します。
- Ctrl+Enterで送信ボタンをクリックします。回答生成中の停止ボタンは押しません。送信ボタンが無効なときは何もしません。
- IMEの変換確定Enterはそのまま確定に使われ、送信されません。
- Shift・Alt・Cmd（Meta）を押したEnterは変更しません。
- ページの読み込み時、コンソールに `[CustomEnter] ChatGPT handler loaded (1.4.1)` と表示されます。

### Slack

- メッセージ入力欄（`data-qa="texty_input"`）でCtrl+Enterを押すと、送信ボタンをクリックします。
- Enterの動作は変更しないため、Enterで改行したい場合はSlackの環境設定で「Enterで改行」を選んでください。

### Discord

- メッセージ入力欄で修飾キーなしのEnterを押したとき、Discordの送信処理へイベントを渡しません。
- Shift+Enterの改行は変更しません。

## 動作確認

各サイトで、日本語の変換確定Enterで送信されないこと、Enterで改行されること（Discordでは送信されないこと）、Ctrl+Enterで送信されること（Claude・ChatGPT・Slack）を確認します。サイトのDOM変更で動かなくなることがあるため、その場合はセレクタを見直してください。Claude Codeでは、スキル `.claude/skills/chrome-extension-fix` で調査から修正まで行えます（「ChatGPTのEnterで改行できなくなった」などと頼みます）。
