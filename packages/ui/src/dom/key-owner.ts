/** Which editor a key press is for, when the page holds more than one, or fields of its own. */

interface OpenEditor {
  readonly element: HTMLElement;
  readonly isFullPage: boolean;
  isPaused: boolean;
}

const editors: OpenEditor[] = [];
/** The editor pressed or focused last, unless something else on the page was since. */
let inUse: HTMLElement | undefined;

function noteUse(event: Event): void {
  const target = event.target;
  inUse =
    target instanceof Node
      ? editors.find(({ element }) => element.contains(target))?.element
      : undefined;
}

/** Take part in sharing the keys. Returns how to stop. */
export function registerEditor(element: HTMLElement, isFullPage: boolean): () => void {
  if (editors.length === 0) {
    document.addEventListener('pointerdown', noteUse, true);
    document.addEventListener('focusin', noteUse, true);
  }
  const editor = { element, isFullPage, isPaused: false };
  editors.push(editor);
  return () => {
    const index = editors.indexOf(editor);
    if (index === -1) return;
    editors.splice(index, 1);
    if (inUse === element) inUse = undefined;
    if (editors.length > 0) return;
    document.removeEventListener('pointerdown', noteUse, true);
    document.removeEventListener('focusin', noteUse, true);
  };
}

/** Leave every key to the page, while it shows a dialog of its own. Returns how to go on. */
export function pauseKeys(element: HTMLElement): () => void {
  const editor = editors.find((open) => open.element === element);
  if (editor) editor.isPaused = true;
  return () => {
    if (editor) editor.isPaused = false;
  };
}

/**
 * Hear every key first, on `window`: while the editor is open, Ghost stops Escape there, so
 * nothing further down gets it. Returns how to stop.
 */
export function listenForKeys(onKeyDown: (event: KeyboardEvent) => void): () => void {
  const listener = (event: KeyboardEvent): void => {
    if (!isComposing(event)) onKeyDown(event);
  };
  window.addEventListener('keydown', listener, true);
  return () => window.removeEventListener('keydown', listener, true);
}

/**
 * Whether a word is being put together from several keys, as in Japanese or Chinese. Escape
 * and Enter are about that word then. Safari ends it before the key, which only 229 gives away.
 */
export function isComposing(event: KeyboardEvent): boolean {
  return event.isComposing || event.keyCode === 229;
}

/** Whether a key press, or a paste, is for the editor that `part` is in. */
export function ownsKey(part: Element, event: Event): boolean {
  const own = editors.find(({ element }) => element.contains(part));
  if (!own) return true;
  if (editors.some(({ isPaused }) => isPaused)) return false;
  // It covers everything else, the other editors included.
  const onTop = editors.filter(({ isFullPage }) => isFullPage).at(-1);
  if (onTop) return own === onTop;
  const target = event.target;
  if (target instanceof Node && own.element.contains(target)) return true;
  // Pressing the picture, or removing the focused button, leaves the focus on the page itself.
  const isOnPage = target === document.body || target === document.documentElement;
  return isOnPage && inUse === own.element;
}
