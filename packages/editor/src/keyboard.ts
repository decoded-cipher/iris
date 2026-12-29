import { isComposing, ownsKey } from 'iris-editor-ui';

export function installKeyboardShortcuts(handlers: {
  /** Only keys meant for this editor count. */
  editor: HTMLElement;
  onUndo: () => void;
  onRedo: () => void;
  /** Left out, Escape is the page's. */
  onEscape?: (() => void) | undefined;
  onCheatsheet: () => void;
}): () => void {
  const handler = (event: KeyboardEvent): void => {
    if (isComposing(event) || !ownsKey(handlers.editor, event)) return;
    if (event.key === 'Escape') {
      if (!handlers.onEscape) return;
      // Inline editors stop propagation when they want Esc for themselves;
      // if the event reaches us, it's available for the close action.
      event.preventDefault();
      handlers.onEscape();
      return;
    }
    const target = event.target as Element | null;
    if (isEditableTarget(target)) return;
    // Read `event.key` rather than `event.code` so layouts where `?`
    // is reached without Shift still match. Modified `?` falls through
    // so browser shortcuts stay intact.
    if (event.key === '?' && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      handlers.onCheatsheet();
      return;
    }
    const accel = event.ctrlKey || event.metaKey;
    if (!accel) return;
    if (event.key === 'z' || event.key === 'Z') {
      event.preventDefault();
      if (event.shiftKey) handlers.onRedo();
      else handlers.onUndo();
      return;
    }
    if (event.key === 'y' || event.key === 'Y') {
      event.preventDefault();
      handlers.onRedo();
    }
  };
  document.addEventListener('keydown', handler);
  return () => document.removeEventListener('keydown', handler);
}

/** Fields that take typed text and have their own undo. Sliders and checkboxes do not. */
export function isEditableTarget(target: Element | null): boolean {
  if (!target) return false;
  if (target instanceof HTMLInputElement) return !UNTYPED_INPUTS.has(target.type);
  return target.tagName === 'TEXTAREA' || (target as HTMLElement).isContentEditable === true;
}

const UNTYPED_INPUTS = new Set(['range', 'checkbox', 'radio', 'color', 'file', 'button']);
