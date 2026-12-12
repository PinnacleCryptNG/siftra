function delay(ms: number) {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

async function waitFor<T>(
  read: () => T | null,
  timeoutMs: number,
  isCancelled: () => boolean,
): Promise<T | null> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (isCancelled()) return null;
    const value = read();
    if (value) return value;
    await delay(100);
  }
  return isCancelled() ? null : read();
}

function editorText(editor: HTMLElement) {
  return (editor.innerText || editor.textContent || "").replace(/\s+/g, " ").trim();
}

/**
 * Put `text` into the widget's contenteditable composer and fire the same
 * input event the widget uses to sync its send state.
 */
function fillComposer(editor: HTMLElement, text: string) {
  editor.focus();
  const selection = window.getSelection();
  const range = document.createRange();
  range.selectNodeContents(editor);
  selection?.removeAllRanges();
  selection?.addRange(range);
  const inserted = document.execCommand("insertText", false, text);
  if (!inserted || !editorText(editor).includes(text.slice(0, 16))) {
    editor.textContent = text;
    editor.dispatchEvent(
      new InputEvent("input", {
        bubbles: true,
        inputType: "insertText",
        data: text,
      }),
    );
  }
}

function sendButton(root: ParentNode) {
  const button = root.querySelector<HTMLButtonElement>('[data-testid="aomi-send"]');
  if (!button || button.disabled || button.getAttribute("aria-disabled") === "true") {
    return null;
  }
  return button;
}

/**
 * Send a starter through the mounted Aomi widget composer so the turn is a
 * real guest message, not a prefilled draft.
 */
export async function deliverAomiPrompt(
  root: ParentNode,
  text: string,
  isCancelled: () => boolean,
): Promise<boolean> {
  const editor = await waitFor(
    () => root.querySelector<HTMLElement>('[data-testid="aomi-composer-input"]'),
    20000,
    isCancelled,
  );
  if (!editor || isCancelled()) return false;

  fillComposer(editor, text);

  const send = await waitFor(
    () => {
      if (!editorText(editor).includes(text.slice(0, 24))) return null;
      return sendButton(root);
    },
    15000,
    isCancelled,
  );
  if (!send || isCancelled()) return false;
  send.click();
  return true;
}
