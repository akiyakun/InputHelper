(() => {
  'use strict';

  console.info('[CustomEnter] Claude handler loaded (1.4.0)');

  // claude.ai's composer is a ProseMirror (tiptap) contenteditable.
  const EDITOR_SELECTOR = [
    '[data-testid="chat-input"]',
    '.ProseMirror[contenteditable="true"]',
  ].join(', ');

  // Only match send buttons: the composer shows a stop button while a
  // response is being generated.
  const SEND_BUTTON_SELECTOR = [
    'button[aria-label="Send message"]',
    'button[aria-label="Send Message"]',
    'button[aria-label="Send"]',
    'button[aria-label="メッセージを送信"]',
    'button[aria-label="送信"]',
  ].join(', ');

  // Set while we re-dispatch a plain Enter so our own listener lets it through.
  let passThrough = false;

  const STOP_BUTTON_SELECTOR = [
    'button[aria-label^="Stop"]',
    'button[aria-label*="停止"]',
  ].join(', ');

  // Walk up from the editor and return the first matching element, without
  // leaving this editor's composer: stop at a fieldset/form, or before an
  // ancestor that also contains another editor (e.g. a message being edited).
  const findInComposer = (editor, selector) => {
    for (let node = editor.parentElement; node; node = node.parentElement) {
      const hasOtherEditor = [...node.querySelectorAll(EDITOR_SELECTOR)]
        .some((other) => !editor.contains(other) && !other.contains(editor));
      if (hasOtherEditor) break;
      const match = node.querySelector(selector);
      if (match) return match;
      if (node.matches('fieldset, form')) break;
    }
    return null;
  };

  const findSendButton = (editor) =>
    findInComposer(editor, SEND_BUTTON_SELECTOR);

  const isGenerating = (editor) =>
    !!findInComposer(editor, STOP_BUTTON_SELECTOR);

  const dispatchEnter = (editor, shiftKey) => editor.dispatchEvent(
    new KeyboardEvent('keydown', {
      key: 'Enter',
      code: 'Enter',
      keyCode: 13,
      which: 13,
      shiftKey,
      bubbles: true,
      cancelable: true,
      composed: true,
    }));

  const send = (editor) => {
    const sendButton = findSendButton(editor);
    if (sendButton) {
      if (!sendButton.disabled &&
          sendButton.getAttribute('aria-disabled') !== 'true') {
        sendButton.click();
      }
      return;
    }

    // Fallback when the button selector no longer matches: hand a plain
    // Enter to the site's own submit handler.
    if (isGenerating(editor)) return;
    passThrough = true;
    try {
      dispatchEnter(editor, false);
    } finally {
      passThrough = false;
    }
  };

  const insertNewline = (editor) => {
    // Let the editor handle its own Shift+Enter command first.
    const unhandled = dispatchEnter(editor, true);

    // Synthetic events have no native editing action. If the editor did not
    // consume Shift+Enter, explicitly insert a line break at the selection.
    if (unhandled) {
      if (editor instanceof HTMLTextAreaElement) {
        editor.setRangeText('\n', editor.selectionStart, editor.selectionEnd, 'end');
        editor.dispatchEvent(new Event('input', { bubbles: true }));
      } else {
        document.execCommand('insertLineBreak');
      }
    }
  };

  window.addEventListener('keydown', (event) => {
    if (passThrough) return;
    if (event.key !== 'Enter' && event.keyCode !== 13) return;

    // The event target may be a paragraph inside the contenteditable editor.
    const editor = event.target instanceof Element
      ? event.target.closest(EDITOR_SELECTOR)
      : null;
    if (!editor) return;

    // Preserve IME confirmation without letting Claude submit the message.
    if (event.isComposing || event.keyCode === 229) {
      event.stopImmediatePropagation();
      return;
    }

    if (event.shiftKey || event.altKey || event.metaKey) return;

    event.stopImmediatePropagation();
    event.preventDefault();

    if (event.ctrlKey) {
      if (!event.repeat) send(editor);
      return;
    }

    insertNewline(editor);
  }, true);

})();
