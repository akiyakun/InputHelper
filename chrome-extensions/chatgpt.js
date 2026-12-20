(() => {
  'use strict';

  console.info('[CustomEnter] ChatGPT handler loaded (1.4.1)');

  // ChatGPT serves more than one composer, so keep the known variants together.
  const EDITOR_SELECTOR = [
    '#prompt-textarea',
    // ProseMirror composer (logged in). Don't rely on attributes of the form
    // itself: data-chatgpt-composer was dropped in 2026-12.
    'form [contenteditable="true"][data-composer-markdown]',
    // Plain textarea composer (seen while logged out, 2026-12).
    'textarea#mobile-composer-prompt',
    'form [data-composer-editor-host] textarea',
    'form [data-composer-editor-host] [contenteditable="true"]',
  ].join(', ');

  const SEND_BUTTON_SELECTOR = [
    'button[data-testid="send-button"]',
    'button[data-composer-submit]',
    'button[aria-label="Send prompt"]',
    'button[aria-label="Send message"]',
    'button[aria-label="Send"]',
    'button[aria-label="送信"]',
    'button[aria-label="プロンプトを送信"]',
    'button[aria-label="メッセージを送信"]',
    'button[aria-label="メッセージを送信します"]',
  ].join(', ');

  // Some composers reuse one button for send and stop, switching its label.
  // Click those only while they are labelled as the send button.
  const isSendState = (button) => {
    const { sendLabel, stopLabel } = button.dataset;
    const label = button.getAttribute('aria-label');
    if (sendLabel) return label === sendLabel;
    return !stopLabel || label !== stopLabel;
  };

  window.addEventListener('keydown', (event) => {
    // The event target may be a paragraph inside the contenteditable editor.
    const editor = event.target instanceof Element
      ? event.target.closest(EDITOR_SELECTOR)
      : null;
    if (!editor || (event.key !== 'Enter' && event.keyCode !== 13)) {
      return;
    }

    // Preserve IME confirmation without letting ChatGPT submit the message.
    if (event.isComposing || event.keyCode === 229) {
      event.stopImmediatePropagation();
      return;
    }

    if (event.shiftKey || event.altKey || event.metaKey) {
      return;
    }

    event.stopImmediatePropagation();
    event.preventDefault();

    if (event.ctrlKey) {
      if (event.repeat) return;

      // Only match send buttons: the composer also contains a stop button
      // while a response is being generated.
      const scope = editor.closest('form') || document;
      const sendButton = scope.querySelector(SEND_BUTTON_SELECTOR);
      if (sendButton && isSendState(sendButton) && !sendButton.disabled &&
          sendButton.getAttribute('aria-disabled') !== 'true') {
        sendButton.click();
      }
      return;
    }

    // Let the rich-text editor handle its own Shift+Enter command. Include
    // legacy key codes because editor keymaps can still depend on them.
    const unhandled = editor.dispatchEvent(new KeyboardEvent('keydown', {
      key: 'Enter',
      code: 'Enter',
      keyCode: 13,
      which: 13,
      shiftKey: true,
      bubbles: true,
      cancelable: true,
      composed: true,
    }));

    // Synthetic events have no native editing action. If the editor did not
    // consume Shift+Enter, explicitly insert a line break at the selection.
    if (unhandled) {
      if (editor instanceof HTMLTextAreaElement) {
        // execCommand keeps the undo history, which setRangeText breaks.
        if (document.execCommand('insertText', false, '\n')) return;
        editor.setRangeText('\n', editor.selectionStart, editor.selectionEnd, 'end');
        editor.dispatchEvent(new Event('input', { bubbles: true }));
      } else {
        document.execCommand('insertLineBreak');
      }
    }
  }, true);

})();
