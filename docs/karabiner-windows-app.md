# Windows App用のKarabiner設定

Windows App（`com.microsoft.rdc.macos`）でWindowsへリモート接続しているときのキー操作をKarabiner-Elementsで調整します。

| ファイル | 内容 |
| --- | --- |
| `macos/karabiner/remote-windows-keybind.json` | Cmd→Ctrl変換、Cmd+SpaceでAlfredを開く、Tab+Cmd+BでClipyのスニペットを開く |
| `macos/karabiner/remote-ime.json` | Cmd単押し・英数／かなキーでIME切替（[Synergy](synergy-ime.md)・Chromeリモートデスクトップ用ルールも同梱） |

## ルールの配置順

KarabinerのComplex Modificationsでは上にあるルールが優先されます。使うルールを次の順に並べてください。

1. `Synergy: Cmd tap IME off/on`（Synergyを使う場合）
2. `Windows App: Cmd tap and Eisu/Kana IME off/on`
3. `Windows App: Cmd to Ctrl (disabled while using Synergy)`
4. その他のCmd単押しIMEルール

## Windows AppでCmdをCtrlに変換

`remote-windows-keybind.json` はWindows Appが前面のとき、左Cmdを左Ctrl、右Cmdを右Ctrlへ変換します。Cmd+C/V/A/ZやCmd+Shiftとの組み合わせにも適用されます。Windows Appの接続一覧画面にも適用されます。

SynergyでWindowsを操作中（`customenter_synergy_windows = 1`）は適用しません。

### 手動反映

1. `macos/karabiner/remote-windows-keybind.json` を `~/.config/karabiner/assets/complex_modifications/` にコピーします。
2. KarabinerのComplex Modifications → Add predefined ruleから `Windows App: Cmd to Ctrl (disabled while using Synergy)` を追加します。
3. [ルールの配置順](#ルールの配置順)に従って並べ替えます。

ファイルをコピーするだけでは登録済みの設定は変更されません。

### 動作確認

Windows Appで接続し、Cmd+C/V、Cmd+A、Cmd+Shift+矢印がWindowsのCtrl操作として動くことを確認します。Macの別アプリへ切り替え、Cmdが通常どおり動くことも確認してください。

## Windows Appで英数／かなを切り替え

`remote-ime.json` の `Windows App: Cmd tap and Eisu/Kana IME off/on (v1: PowerToys Ctrl+Shift+9/0)` を追加すると、左Cmd単押しと英数キーでIMEをオフ、右Cmd単押しとかなキーでIMEをオンにします。Cmd+C/Vなどの組み合わせはCtrlとして送ります。ほかの修飾キーを押した状態のCmdは `remote-windows-keybind.json` が変換するため、両方のルールを有効にしてください。

Windows側は[Synergy用](synergy-ime.md)と同じ設定を利用します。

- PowerToys Keyboard Managerの「ショートカットの再マップ」で、Ctrl+Shift+9 → IME Non-Convert、Ctrl+Shift+0 → IME Convertを設定（すべてのアプリ）。
- 無変換でIMEオフ、変換でIMEオンになるよう設定。Google日本語入力では `google-ime/keymap-windows.txt` をインポート（[手順](windows-enter-newline.md#imeの変換中のenter)）、Microsoft IMEではキー割り当てで無変換 → IME-オフ、変換 → IME-オンを設定。

`macos/karabiner/remote-ime.json` を `~/.config/karabiner/assets/complex_modifications/` にコピーし、Add predefined ruleから上記のWindows Appルールを追加し、[ルールの配置順](#ルールの配置順)に従って並べ替えます。

Windows Appが前面のときだけ適用し、SynergyでWindowsを操作中は適用しません。接続一覧画面でもキーは変換されます。

RDP接続先で、左右Cmd単押しと英数／かなキーによる切替、同じキーを連打した場合のIME状態維持、Cmd+C/V、Shiftを先に押したCmdとの組み合わせを確認してください。

## Windows App使用中にCmd+SpaceでAlfredを開く

`remote-windows-keybind.json` は、Windows Appが前面でも左右Cmd+SpaceでMac側のAlfred 5の検索欄を開きます。AppleScriptの `search` コマンドで直接呼び出します。

Cmd→Ctrl変換時に左右Cmdの押下状態を変数へ記録し、キーを離したら解除します。`remote-ime.json` のWindows Appルールにも同じ記録処理が必要なので、両ファイルの登録済みルールを更新してください。IME切替 → Cmd→Ctrlの順序は維持します。

物理Ctrl+Space、Cmd+Shift+Spaceはこの起動処理の対象外です。Synergy操作中も適用しません。Alfredが開いたらCmdを離して入力してください。

動作確認: RDP中の左右Cmd+Spaceによる検索欄の表示、Cmd単押しのIME切替、Cmd+C/V、物理Ctrl+SpaceのWindows側への送信を確認します。初回にmacOSからAlfredの操作許可を求められた場合は許可してください。

## Windows App使用中にTab+Cmd+BでClipyのスニペットを開く

Windows AppではCmdがCtrlに変換されるので、MacのClipyのショートカットが効きません。`remote-windows-keybind.json` は、Windows Appが前面のときにTab+左Cmd+Bを押すと、Clipyのスニペット表示用ショートカットであるCtrl+Cmd+BをMac側へ送ります。

Tabを押している間は右Ctrlとして扱う個人設定のKarabinerルール（「Tab Emacs」、本リポジトリには含みません）を前提にしています。このルールでTab+Cmd+BはMacではCtrl+Cmd+Bになります。Windows App使用中は左Cmdが左Ctrlに変わるため、このルールは左Ctrl・右Ctrlの同時押しと、左Cmdの押下状態の記録で判定します。

右CmdはTabと同じ右Ctrlに変換され、Tabを押しているかどうかを区別できないため対象外です。右Cmdを押している間は発火しないので、左右Cmd+BはそのままWindows側へ送ります。Synergy操作中も適用しません。

既存の `Windows App: Cmd to Ctrl ...` ルールに追加した処理なので、登録済みのルールを一度削除して[手動反映](#手動反映)の手順で追加し直し、配置順を戻してください。

Clipyのショートカットを変更した場合は、このルールの `to` も合わせて変更してください。

Clipyは選んだ項目をクリップボードへ入れたあと、ソフトウェアでCmd+Vを送って貼り付けます。Windows AppはこのCmdを受け取らず `v` だけを入力し、KarabinerもソフトウェアのキーはCtrlに変換できません。そのため、Clipyの環境設定で「選択後に自動でペースト」をオフにし、選んだあとに自分でCmd+V（RDP中はCtrl+Vとして送信）を押して貼り付けます。コマンドで変更する場合は次を実行します。

```bash
defaults write com.clipy-app.Clipy kCPYPrefInputPasteCommandKey -bool false
```

この設定はMacのアプリでも有効になるため、Macでも選んだあとにCmd+Vを押します。

動作確認: RDP中にTab+左Cmd+Bを押してスニペットのメニューが表示され、選んだあとCmd+Vで接続先に貼り付けられることを確認します。Cmd+B（Ctrl+B）とTab単押しがWindows側へ送られることも確認してください。
