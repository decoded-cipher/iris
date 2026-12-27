export function installKeyboardShortcuts(handlers: {
  onUndo: () => void;
  onRedo: () => void;
  onEscape: () => void;
  onCheatsheet: () => void;
}): () => void {
  const handler = (event: KeyboardEvent): void => {
    if (event.key === 'Escape') {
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

function isEditableTarget(target: Element | null): boolean {
  if (!target) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  const editable = (target as HTMLElement).isContentEditable;
  return editable === true;
}
