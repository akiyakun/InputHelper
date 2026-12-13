// Claudeデスクトップアプリが前面のとき、Enterを改行（Shift+Enter）に、Ctrl+Enterを送信（Enter）にする。
//
// RDP（GNOMEのリモートログイン）で届くキーはevdevを通らないため、xremapやkeydのような
// 入力デバイスを読むツールでは変換できない。そこでGNOME Shellの中でキーを横取りする。
//
// - Claudeが前面の間だけ、Return・KP_Enter・Ctrl+Return・Ctrl+KP_Enterをグローバルに取る。
// - Enterを取ったら、仮想キーボードからShift+Enterを送る（Shift付きは取っていないので
//   そのままClaudeに届く）。日本語入力の変換中もShift+EnterがIMEに届くので、Mozcのキー設定で
//   Shift+Enterを確定にしておく（linux/mozc/keymap.txt）。
// - Ctrl+Enterを取ったら、Ctrlが離されるのを待ち、Enterの横取りを一時的に止めてからEnterを送る。
//   仮想キーボードからはほかの入力デバイスが押しているCtrlを離せないため、待つ必要がある。
// - 送るEnterは、押されたキーとは別のキー（ReturnならテンキーのKP_Enter、KP_EnterならReturn）に
//   する。押されたままのキーを仮想キーボードから押すと、GNOMEが二重押しとして捨てるため。
//   アプリもMozcもKP_EnterをEnterと同じに扱う。

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import Shell from 'gi://Shell';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

const LOG_PREFIX = '[claude-enter-newline]';

// ウィンドウのWM_CLASS・アプリIDがこのどれかなら対象にする（大文字小文字は区別しない）。
const TARGET_APP_IDS = ['com.anthropic.claude', 'claude', 'claude-desktop'];

// テスト用に対象を足す（GNOME Shellの環境変数、カンマ区切り）。
const EXTRA_APP_IDS_ENV = 'INPUTHELPER_CLAUDE_EXTRA_APP_IDS';

const NEWLINE_ACCELERATORS = ['Return', 'KP_Enter'];
const SEND_ACCELERATORS = ['<Control>Return', '<Control>KP_Enter'];

// Ctrlが離されるのを待つ間隔と上限（ミリ秒）。上限を過ぎたら送信を取りやめる。
const RELEASE_POLL_MS = 10;
const RELEASE_TIMEOUT_MS = 5000;

// 送信用のEnterを送ってから、Enterの横取りを再開するまでの時間（ミリ秒）。
const REGRAB_DELAY_MS = 150;

export default class ClaudeEnterNewlineExtension extends Extension {
    enable() {
        this._targets = new Set(TARGET_APP_IDS);
        for (const id of (GLib.getenv(EXTRA_APP_IDS_ENV) ?? '').split(','))
            if (id.trim())
                this._targets.add(id.trim().toLowerCase());

        const seat = Clutter.get_default_backend().get_default_seat();
        this._keyboard = seat.create_virtual_device(Clutter.InputDeviceType.KEYBOARD_DEVICE);

        this._grabs = new Map(); // accelerator -> {action, name}
        this._passAccelerator = null; // 送信のために一時的に外しているEnterのアクセラレータ
        this._waitId = 0;
        this._regrabId = 0;
        this._lastFocusDescription = null;

        this._focusId = global.display.connect('notify::focus-window', () => this._update());
        this._acceleratorId = global.display.connect('accelerator-activated',
            (_display, action) => this._onAccelerator(action));
        this._update();
    }

    disable() {
        global.display.disconnect(this._focusId);
        global.display.disconnect(this._acceleratorId);
        for (const id of [this._waitId, this._regrabId])
            if (id)
                GLib.source_remove(id);
        for (const accelerator of [...this._grabs.keys()])
            this._ungrab(accelerator);
        this._keyboard?.run_dispose();
        this._keyboard = null;
        this._grabs = null;
        this._targets = null;
    }

    _isTarget(window) {
        if (!window)
            return false;
        const ids = [
            window.get_wm_class(),
            window.get_wm_class_instance(),
            window.get_gtk_application_id(),
            window.get_sandboxed_app_id(),
        ];
        const target = ids.some(id => id && this._targets.has(id.toLowerCase()));

        const description = `wm_class=${ids[0]} instance=${ids[1]} app_id=${ids[2]} target=${target}`;
        if (description !== this._lastFocusDescription) {
            this._lastFocusDescription = description;
            console.log(`${LOG_PREFIX} focus: ${description}`);
        }
        return target;
    }

    _update() {
        const target = this._isTarget(global.display.focus_window);
        for (const accelerator of NEWLINE_ACCELERATORS)
            this._setGrab(accelerator, target && accelerator !== this._passAccelerator);
        for (const accelerator of SEND_ACCELERATORS)
            this._setGrab(accelerator, target);
    }

    _setGrab(accelerator, wanted) {
        if (wanted && !this._grabs.has(accelerator))
            this._grab(accelerator);
        else if (!wanted && this._grabs.has(accelerator))
            this._ungrab(accelerator);
    }

    _grab(accelerator) {
        const action = global.display.grab_accelerator(accelerator, Meta.KeyBindingFlags.NONE);
        if (action === Meta.KeyBindingAction.NONE) {
            console.warn(`${LOG_PREFIX} could not grab ${accelerator}`);
            return;
        }
        const name = Meta.external_binding_name_for_action(action);
        Main.wm.allowKeybinding(name, Shell.ActionMode.NORMAL);
        this._grabs.set(accelerator, {action, name});
    }

    _ungrab(accelerator) {
        const {action, name} = this._grabs.get(accelerator);
        global.display.ungrab_accelerator(action);
        Main.wm.allowKeybinding(name, Shell.ActionMode.NONE);
        this._grabs.delete(accelerator);
    }

    _acceleratorFor(action) {
        for (const [accelerator, grab] of this._grabs)
            if (grab.action === action)
                return accelerator;
        return null;
    }

    _onAccelerator(action) {
        const accelerator = this._acceleratorFor(action);
        if (!accelerator)
            return;
        // 押されたキーと別のキーを送る（ファイル冒頭の説明を参照）。
        const enter = accelerator.endsWith('KP_Enter') ? Clutter.KEY_Return : Clutter.KEY_KP_Enter;
        if (NEWLINE_ACCELERATORS.includes(accelerator))
            this._tap([Clutter.KEY_Shift_L, enter]);
        else if (SEND_ACCELERATORS.includes(accelerator))
            this._sendAfterControlReleased(enter);
    }

    _tap(keyvals) {
        const time = GLib.get_monotonic_time();
        for (const keyval of keyvals)
            this._keyboard.notify_keyval(time, keyval, Clutter.KeyState.PRESSED);
        for (const keyval of [...keyvals].reverse())
            this._keyboard.notify_keyval(time, keyval, Clutter.KeyState.RELEASED);
    }

    _sendAfterControlReleased(enter) {
        if (this._waitId)
            return;
        // Ctrlを離すまでの間に前面のウィンドウが変わったら、別のアプリにEnterを送らないよう取りやめる。
        const window = global.display.focus_window;
        let waited = 0;
        this._waitId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, RELEASE_POLL_MS, () => {
            const [, , modifiers] = global.get_pointer();
            if (global.display.focus_window !== window) {
                console.log(`${LOG_PREFIX} focus changed before Ctrl was released; not sending`);
            } else if (modifiers & Clutter.ModifierType.CONTROL_MASK) {
                waited += RELEASE_POLL_MS;
                if (waited < RELEASE_TIMEOUT_MS)
                    return GLib.SOURCE_CONTINUE;
                console.log(`${LOG_PREFIX} Ctrl was held too long; not sending`);
            } else {
                this._send(enter);
            }
            this._waitId = 0;
            return GLib.SOURCE_REMOVE;
        });
    }

    _send(enter) {
        // 送るEnterと同じキーを取ったままだと、また改行に変換されるので、そのキーだけいったん外す。
        // 押されたほうのキーは取ったままなので、この間に押されたEnterも改行に変換される。
        // ただし外している間（REGRAB_DELAY_MS）に同じキー（ふつうはテンキーのEnter）を押すと、
        // 変換されずにそのまま届く。
        this._passAccelerator = enter === Clutter.KEY_KP_Enter ? 'KP_Enter' : 'Return';
        this._update();
        this._tap([enter]);

        if (this._regrabId)
            GLib.source_remove(this._regrabId);
        this._regrabId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, REGRAB_DELAY_MS, () => {
            this._regrabId = 0;
            this._passAccelerator = null;
            this._update();
            return GLib.SOURCE_REMOVE;
        });
    }
}
