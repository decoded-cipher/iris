/** Writing a text on the picture: the invisible field that takes the keys, and its format bar. */

import {
  type AnnotateState,
  deleteShapes,
  replaceShape,
  reviseText,
  type Store,
  type StylePalette,
  selectShapes,
  type TextShape,
  type Viewport,
} from 'iris-editor-core';
import { buildFloatBar } from '../../dom/float-bar.js';
import type { IconName } from '../../icons.js';
import type { Kit } from '../../kit.js';
import { boundsOnScreen } from './selection.js';
import { ANNOTATE_TEXT } from './text.js';
import { buildTextEditor } from './text-editor.js';

export interface TextSessionOptions {
  readonly kit: Kit;
  readonly stage: HTMLElement;
  readonly overlay: HTMLDivElement;
  readonly store: Store<AnnotateState>;
  getViewport(): Viewport;
  onStyle(change: Partial<StylePalette>): void;
  commit(): void;
  /** Editing began or ended. */
  onChange(): void;
}

export interface TextSession {
  readonly editingId: string | null;
  /** `selectAll` makes the first key replace what is there. */
  open(shape: TextShape, selectAll?: boolean): void;
  /** Line the field up with the text after either has changed. */
  sync(): void;
  /** Whether this press is the one that ended the last edit, so it does nothing else. */
  endedBy(event: PointerEvent): boolean;
  /** Keep what is written, if a text is open. */
  finish(): void;
  destroy(): void;
}

export function buildTextSession(options: TextSessionOptions): TextSession {
  const { kit, stage, overlay, store, getViewport, onStyle } = options;
  const words = kit.text(ANNOTATE_TEXT);
  let editingId: string | null = null;
  let lastPress: PointerEvent | undefined;

  const shapeBeingEdited = (): TextShape | undefined => {
    const shape = store.get().shapes.find(({ id }) => id === editingId);
    return shape?.kind === 'text' ? shape : undefined;
  };

  function finish(press?: PointerEvent): void {
    const shape = shapeBeingEdited();
    editingId = null;
    lastPress = press;
    editor.close();
    bar.container.hidden = true;
    // A blank text has nothing to show or select.
    if (shape && shape.text.trim() === '') {
      store.update((current) => deleteShapes(current, [shape.id]));
    } else if (press) {
      store.update((current) => selectShapes(current, []));
    }
    options.commit();
    options.onChange();
  }

  const editor = buildTextEditor({
    label: words.editedText,
    host: overlay,
    onInput(text) {
      const shape = shapeBeingEdited();
      if (!shape) return;
      store.update((current) => replaceShape(current, reviseText(shape, { text })));
      sync();
    },
    onCommit: finish,
  });

  const bar = buildFloatBar(kit, stage, words.textFormat);
  bar.container.classList.add('iris-text-format');
  // Keep the caret in the text.
  bar.container.addEventListener('mousedown', (event) => event.preventDefault());
  const formats = bar.addGroup();
  const toggles: Array<{ button: HTMLButtonElement; isOn(shape: TextShape): boolean }> = [];
  function addToggle(
    name: IconName,
    label: string,
    isOn: (shape: TextShape) => boolean,
    change: (on: boolean) => Partial<StylePalette>,
  ): void {
    const button = bar.addButton(formats, name, label, () => {
      const shape = shapeBeingEdited();
      if (shape) onStyle(change(!isOn(shape)));
    });
    toggles.push({ button, isOn });
  }
  addToggle(
    'bold',
    words.bold,
    (shape) => shape.fontWeight === 'bold',
    (on) => ({ fontWeight: on ? 'bold' : 'normal' }),
  );
  addToggle(
    'italic',
    words.italic,
    (shape) => shape.fontStyle === 'italic',
    (on) => ({ fontStyle: on ? 'italic' : 'normal' }),
  );
  addToggle(
    'underline',
    words.underline,
    (shape) => shape.underline === true,
    (underline) => ({ underline }),
  );
  addToggle(
    'strikethrough',
    words.strikethrough,
    (shape) => shape.strikethrough === true,
    (strikethrough) => ({ strikethrough }),
  );
  bar.addButton(bar.addGroup(), 'clearFormat', words.clearFormat, () =>
    onStyle({ fontWeight: 'normal', fontStyle: 'normal', underline: false, strikethrough: false }),
  );

  function sync(): void {
    const shape = shapeBeingEdited();
    if (!shape) return;
    const viewport = getViewport();
    editor.restyle(shape, viewport);
    for (const { button, isOn } of toggles)
      button.setAttribute('aria-pressed', String(isOn(shape)));
    bar.place(boundsOnScreen([shape], viewport));
  }

  return {
    get editingId() {
      return editingId;
    },
    open(shape, selectAll = false) {
      editingId = shape.id;
      editor.open(shape, getViewport(), selectAll);
      bar.container.hidden = false;
      sync();
      options.onChange();
    },
    sync,
    endedBy: (event) => event === lastPress,
    finish() {
      if (editingId !== null) finish();
    },
    destroy() {
      editor.destroy();
      bar.container.remove();
    },
  };
}
