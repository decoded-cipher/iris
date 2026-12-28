/** The bar by the selected shape: mirror, order, copy, delete, and the ways to edit a text. */

import {
  type AnnotateState,
  bringShapeToFront,
  deleteShape,
  duplicateShape,
  replaceShape,
  type Shape,
  type Store,
  type TextShape,
  type Viewport,
} from 'iris-editor-core';
import { buildFloatBar } from '../../dom/float-bar.js';
import { keyboardOnly } from '../../dom/keyboard-only.js';
import { SELECTION_TEXT } from '../../dom/text.js';
import type { Kit } from '../../kit.js';
import { boundsOnScreen, selectedShapeOf } from './selection.js';
import { toggleFixedWidth } from './uniform-resize.js';

export interface ShapeToolbarOptions {
  readonly kit: Kit;
  /** Positioned ancestor the toolbar is placed in. */
  readonly stage: HTMLElement;
  readonly store: Store<AnnotateState>;
  commit(): void;
  announce(message: string): void;
  /** "Position and size" was pressed. */
  onPosition(anchor: HTMLElement): void;
  /** "Edit text" was pressed. Without this the button isn't offered. */
  onEditText?(shape: TextShape): void;
  /** The toolbar is hiding while it holds focus: focus a control that stays. */
  moveFocusOut(): void;
}

export interface ShapeToolbar {
  readonly positionButton: HTMLButtonElement;
  update(shape: Shape | null, viewport: Viewport): void;
  destroy(): void;
}

export function buildShapeToolbar(options: ShapeToolbarOptions): ShapeToolbar {
  const { kit, stage, store, commit, announce, onEditText } = options;
  const text = kit.text(SELECTION_TEXT);
  const bar = buildFloatBar(kit, stage, text.shape);

  const withSelected = (run: (shape: Shape) => void) => (): void => {
    const shape = selectedShapeOf(store.get());
    if (shape) run(shape);
  };
  function change(next: Shape): void {
    store.update((current) => replaceShape(current, next));
    commit();
  }

  const main = bar.addGroup();
  const flip = bar.addButton(
    main,
    'flipHorizontal',
    text.flip,
    withSelected((shape) => {
      if (mirrors(shape)) change({ ...shape, flipX: !shape.flipX });
    }),
  );
  const front = bar.addButton(
    main,
    'bringToFront',
    text.bringToFront,
    withSelected(({ id }) => {
      if (store.get().shapes.at(-1)?.id === id) return;
      store.update((current) => bringShapeToFront(current, id));
      commit();
      announce(text.broughtToFront);
    }),
  );
  bar.addButton(
    main,
    'duplicate',
    text.duplicate,
    withSelected(({ id }) => {
      store.update((current) => duplicateShape(current, id));
      commit();
      announce(text.copied);
    }),
  );
  const position = keyboardOnly(
    bar.addButton(main, 'position', text.position, () => options.onPosition(position)),
  );
  position.setAttribute('aria-haspopup', 'dialog');
  bar.addButton(
    main,
    'delete',
    text.delete,
    withSelected(({ id }) => {
      store.update((current) => deleteShape(current, id));
      commit();
      announce(text.deleted);
    }),
  );

  const widthGroup = bar.addGroup();
  const fixed = bar.addButton(
    widthGroup,
    'fixedText',
    text.fixedWidth,
    withSelected((shape) => {
      if (shape.kind === 'text') change(toggleFixedWidth(shape));
    }),
  );
  const editGroup = bar.addGroup();
  const editText = document.createElement('button');
  editText.type = 'button';
  editText.className = 'iris-shape-toolbar-button';
  editText.dataset.action = 'edit';
  editText.textContent = text.editText;
  editText.addEventListener(
    'click',
    withSelected((shape) => {
      if (shape.kind === 'text') onEditText?.(shape);
    }),
  );
  editGroup.append(editText);

  return {
    positionButton: position,
    update(shape, viewport) {
      const { container } = bar;
      if (!shape && container.contains(document.activeElement)) options.moveFocusOut();
      container.hidden = shape === null;
      if (!shape) return;
      flip.hidden = !mirrors(shape);
      widthGroup.hidden = shape.kind !== 'text';
      editGroup.hidden = shape.kind !== 'text' || onEditText === undefined;
      fixed.setAttribute(
        'aria-pressed',
        String(shape.kind === 'text' && shape.wrapWidth !== undefined),
      );
      position.hidden = !hasFields(shape);
      // Not `disabled`: that would drop keyboard focus once it's pressed.
      front.setAttribute('aria-disabled', String(store.get().shapes.at(-1)?.id === shape.id));
      bar.place(boundsOnScreen(shape, viewport));
    },
    destroy: () => bar.container.remove(),
  };
}

type MirroredShape = Extract<Shape, { flipX?: boolean }>;

/** Shapes that look different in a mirror. Lines have ends to drag instead. */
function mirrors(shape: Shape): shape is MirroredShape {
  return shape.kind === 'text' || shape.kind === 'emoji' || shape.kind === 'sticker';
}

/** Drawn strokes have no numbers to type; the rest do. */
function hasFields(shape: Shape): boolean {
  return shape.kind !== 'path' && shape.kind !== 'freehand' && shape.kind !== 'highlight';
}
