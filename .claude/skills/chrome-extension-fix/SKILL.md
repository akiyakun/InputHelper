---
name: chrome-extension-fix
description: ブラウザ版のChatGPT・Claude・Slack・Discordの更新で、Chrome拡張CustomEnterのEnter改行やCtrl+Enter送信が効かなくなったときに、サイトのDOMを調べて直す。「ChatGPTのEnterで改行できなくなった」「ブラウザのClaudeでEnterを押すと送信される」「Ctrl+Enterで送信できない」「サイトが更新されて拡張機能が動かない」などと頼まれたときに使う。デスクトップアプリ（Karabiner・AutoHotkey・GNOME拡張）の不具合には使わない。
---

# CustomEnterのサイト更新対応

サイトのDOM変更で動かなくなった `chrome-extensions/` のスクリプトを直す。やり取りは日本語で行う。

## 1. 対象の確認

1. `docs/chrome-extension-customenter.md` で、対象サイトの本来の動作を確認する。
2. 対象のスクリプト（`chatgpt.js`・`claude.js`・`slack.js`・`discord.js`）と `manifest.json` の `matches` を読む。サイトのドメインが変わっていれば、`matches` も直す。
3. デスクトップアプリの話なら、このスキルではなく `docs/karabiner-enter-newline.md` や `docs/windows-enter-newline.md` を見る。

## 2. 実際の画面を調べる

推測でセレクタを足さず、必ず実際の画面のDOMを見る。

- **ユーザーが普段使っている状態の画面を見る。** ログイン前と後、トップ画面と会話画面、画面の幅で、入力欄の作りが違うことがある。ログアウト画面だけを見て「直った」と言わない。
- ログイン後の画面は、ユーザーの了解を得て普段のChrome（Claude in Chrome）で開くか、アプリ内ブラウザでユーザーにログインしてもらう。どちらも使えなければ、下のコードをDevToolsのコンソールで実行し、結果を貼ってもらう。
- 会話の内容は読まない。調べるのは入力欄とボタンの属性だけにする。

入力欄とボタンを調べるコード（`OLD` には、直す前のスクリプトの入力欄セレクタを入れる）:

```js
(() => {
  const OLD = '#prompt-textarea';
  const attrs = (el) => el.tagName.toLowerCase() + ' ' + [...el.attributes]
    .filter((a) => !['class', 'style', 'd', 'value'].includes(a.name))
    .map((a) => `${a.name}="${a.value.slice(0, 60)}"`).join(' ');
  return [...document.querySelectorAll('textarea, [contenteditable="true"], [role="textbox"]')]
    .map((e) => {
      const parents = [];
      for (let n = e.parentElement; n && n !== document.body && parents.length < 10; n = n.parentElement) {
        parents.push(attrs(n));
      }
      const scope = e.closest('form, fieldset') || e.parentElement;
      return {
        self: attrs(e),
        visible: !!e.getClientRects().length,
        matchesOld: !!e.closest(OLD),
        parents,
        buttons: [...scope.querySelectorAll('button')].map(attrs),
      };
    });
})()
```

送信ボタンは、文字を入れるまで隠れていたり無効だったりする。テスト用の文字を入れてからも調べる。

### 原因の切り分け

| 結果 | 見るところ |
| --- | --- |
| コンソールに `[CustomEnter] ... handler loaded` が出ない（ChatGPT・Claude） | 拡張機能が無効、更新後に再読み込みしていない、`matches` が合わない |
| 読み込まれているが `matchesOld` が `false` | 入力欄のセレクタ |
| セレクタは合うのにEnterで送信される | サイトが `window` のキャプチャ段階で先に処理している、`keydown` 以外（`beforeinput`・`submit` など）で送信している |
| 送信はされないが改行もされない | Shift+Enterを送り直す処理、`insertLineBreak`／`setRangeText` の処理 |
| Ctrl+Enterだけ効かない | 送信ボタンのセレクタ（`data-testid`・`aria-label` の言語違い） |

## 3. 修正

- 新しいセレクタは**追加**し、古いものは残す。サイトは新旧の画面を併用して出し分けることがある。
- 自動生成のクラス名（`x6s0dn4` など）やID（`:r1:` など）は使わない。`id`、`data-*`、`aria-label`、`name` を使う。
- 外側の `form` の属性と組み合わせた指定は、その属性がなくなるだけで動かなくなる。なるべく入力欄そのものの属性で指定する。
- 検索欄や設定画面など、メッセージ入力欄でない場所に一致しないようにする。
- 送信と停止が同じボタンのサイトがある。回答生成中にCtrl+Enterで停止ボタンを押さないようにする。
- IMEの変換確定Enter（`isComposing`、`keyCode === 229`）を送信や改行に使わない処理を壊さない。
- コードのコメントは英語で短く書く。
- 拡張機能のバージョンを上げる（`manifest.json`、`chatgpt.js` と `claude.js` の読み込みログ、ドキュメントのログの例）。
- 動作や対象の入力欄が変わったら、`docs/chrome-extension-customenter.md` も直す。

構文を確認する。

```bash
for f in chrome-extensions/*.js; do node --check "$f" || echo "NG: $f"; done
python3 -m json.tool chrome-extensions/manifest.json >/dev/null && echo "manifest OK"
```

## 4. 動作確認

普段のChromeで確認する場合は、先にユーザーに次の作業を頼む（`chrome://` のページはClaudeから操作できない）。

1. `chrome://extensions` を開き、CustomEnterの更新ボタンを押す。
2. 対象サイトのタブを再読み込みする。入力途中の文章は消えることがあるので、先に控えてもらう。

拡張機能が入っていないブラウザでは、修正したスクリプトの中身をページで実行して確認できる。ただし、拡張機能はページより先に読み込まれる（`document_start`）ので、最後は普段のChromeでも確認する。

メッセージを実際に送らないよう、入力前に送信ボタンのクリックとフォーム送信を止めておく。`SEND` には、調べた送信ボタンのセレクタを入れる。これで止まるのはボタンとフォームからの送信だけで、サイトがEnterを直接処理する送信は止まらない。そのため、修正版を読み込ませる前にEnterを押さない。また、`claude.js` は送信ボタンが見つからないと修飾キーなしのEnterをサイトに渡すので、Claudeでは送信ボタンのセレクタが一致することを確かめてからCtrl+Enterを試す。`slack.js` は修飾キーなしのEnterに手を加えないので、SlackではEnterを押すとサイトの設定しだいで送信される。設定が「Enterで改行」だと分かるまでEnterは押さず、確認は自分宛てのDMで行う。

```js
window.__ceLog = [];
const SEND = 'form button[type="submit"]';
const block = (name) => (e) => {
  if (name === 'click' && !e.target.closest?.(SEND)) return;
  window.__ceLog.push(`${name} blocked`);
  e.preventDefault();
  e.stopImmediatePropagation();
};
window.addEventListener('submit', block('submit'), true);
window.addEventListener('click', block('click'), true);
```

`aaa` → Enter → `bbb` のように入力し、次を確かめる。

- Enterで改行され、送信されない（Discordは送信されないことだけ、Slackはサイトの設定どおり）
- 2行目に続けて入力でき、入力欄の高さも広がる
- Cmd+Z（WindowsはCtrl+Z）で、改行とその前の入力を取り消せる
- Shift+Enterの改行がこれまでどおり動く
- 1行目の文字が消えずに残っている（結果がおかしいときは、途中でユーザーがページを操作していないか確かめ、空の状態からやり直す）
- Ctrl+Enterで送信処理が呼ばれる（`__ceLog` に `click blocked` か `submit blocked` が残る。Discordを除く）
- 日本語の変換確定Enterで送信も改行もされない。疑似イベントでは確かめきれないので、ユーザーにも試してもらう

終わったらテスト用の文字を消し、ページを再読み込みして、仕込んだコードを外す。

## 5. 報告

- 原因（どの属性がどう変わったか）、直した内容、確認できたこと、**確認できていないこと**（ログイン後の画面、生成中の動作など）を分けて伝える。
- 他のPCでも使っている場合は、それぞれでリポジトリを更新し、`chrome://extensions` の更新ボタンを押す必要があることを伝える。
- コミットは頼まれたときだけ行う。調べたDOMやログに、ユーザー名・会話のタイトル・会話のURLが入っていないことを確かめる。
