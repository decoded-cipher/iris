/**
 * Document-level keyboard handling for a selected shape: Esc deselects,
 * Delete/Backspace removes, Cmd/Ctrl+D duplicates, arrow keys nudge (Shift = 10px). Shared by the
 * Annotate and Sticker tabs, which edit the same shape store.
 */

import {
  type AnnotateState,
  deleteShape,
  duplicateShape,
  replaceShape,
  type Store,
  selectShape,
  translateShape,
} from 'iris-editor-core';
import { ownsKey } from '../../dom/key-owner.js';
import { SELECTION_TEXT } from '../../dom/text.js';
import type { Kit } from '../../kit.js';
import { selectedShapeOf } from './selection.js';

export interface ShapeKeyboardOptions {
  readonly kit: Kit;
  /** The tool's stage: only keys meant for its editor count. */
  readonly stage: HTMLElement;
  readonly store: Store<AnnotateState>;
  /** Record a history step after a delete or nudge. */
  readonly commit: (merge?: string) => void;
  /** Polite live-region announcement. */
  readonly announce: (message: string) => void;
}

/** Install the handler on `document`; returns the detach function. */
export function attachShapeKeyboard(options: ShapeKeyboardOptions): () => void {
  const { stage, store, commit, announce } = options;
  const text = options.kit.text(SELECTION_TEXT);
  const onKeyDown = (event: KeyboardEvent): void => {
    if (!ownsKey(stage, event)) return;
    // `event.target` is an EventTarget; keydown on `document` always comes
    // from an Element (or the document itself, which isEditableTarget rejects).
    const target = event.target instanceof Element ? event.target : null;
    if (isEditableTarget(target)) return;
    // Popovers that handle their own keys (the emoji picker's grid uses the
    // arrows, Esc closes it) opt out of the canvas shortcuts.
    if (target?.closest('[data-iris-own-keys]')) return;
    const state = store.get();
    if (event.key === 'Escape') {
      // With a selection, Esc deselects and stops the editor-level
      // Esc-to-close handler from firing on top. Without one it falls through.
      if (state.selectedId !== null) {
        event.preventDefault();
        event.stopPropagation();
        store.update((current) => selectShape(current, null));
        // Focus doesn't move, so a screen reader user needs a cue.
        announce(text.cleared);
      }
      return;
    }
    if (event.key === 'Delete' || event.key === 'Backspace') {
      if (state.selectedId === null) return;
      event.preventDefault();
      const id = state.selectedId;
      store.update((current) => deleteShape(current, id));
      commit();
      return;
    }
    if (event.key.toLowerCase() === 'd' && (event.ctrlKey || event.metaKey)) {
      const id = state.selectedId;
      if (id === null || event.shiftKey || event.altKey) return;
      event.preventDefault();
      store.update((current) => duplicateShape(current, id));
      commit();
      announce(text.copied);
      return;
    }
    if (
      event.key === 'ArrowUp' ||
      event.key === 'ArrowDown' ||
      event.key === 'ArrowLeft' ||
      event.key === 'ArrowRight'
    ) {
      const selected = selectedShapeOf(state);
      if (!selected) return;
      // Leave Ctrl/Alt/Meta + Arrow to the OS and browser.
      if (event.ctrlKey || event.altKey || event.metaKey) return;
      // There the arrows move between tools.
      if (target?.closest('[role="tablist"]')) return;
      const step = (event.shiftKey ? 10 : 1) * Math.max(1, Math.round(state.unit ?? 1));
      const dx = event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0;
      const dy = event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0;
      event.preventDefault();
      const moved = translateShape(selected, dx, dy);
      store.update((current) => replaceShape(current, moved));
      commit(`nudge ${selected.id}`);
    }
  };
  // Capture phase so the tab sees Esc / Delete before the editor's
  // document-level shortcut handler; ignored keys fall through.
  document.addEventListener('keydown', onKeyDown, true);
  return () => document.removeEventListener('keydown', onKeyDown, true);
}

/** Inputs, textareas and contenteditable keep their own key handling. */
function isEditableTarget(target: Element | null): boolean {
  if (!target) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA') return true;
  return target instanceof HTMLElement && target.isContentEditable;
}
