/** The bar by the selected shapes: mirror, order, copy, delete, and the ways to edit a text. */

import {
  type AnnotateState,
  areInFront,
  bringShapesToFront,
  deleteShapes,
  duplicateShapes,
  replaceShape,
  type Shape,
  type Store,
  selectedShapeOf,
  type TextShape,
} from 'iris-editor-core';
import { buildFloatBar } from '../../dom/float-bar.js';
import { keyboardOnly } from '../../dom/keyboard-only.js';
import { SELECTION_TEXT } from '../../dom/text.js';
import { fillIn, type Kit } from '../../kit.js';
import type { ScreenBounds } from './selection.js';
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
  /** Show it for the selected shapes, by where they are on screen, or hide it for `null`. */
  update(shapes: ReadonlyArray<Shape>, bounds: ScreenBounds | null): void;
  destroy(): void;
}

export function buildShapeToolbar(options: ShapeToolbarOptions): ShapeToolbar {
  const { kit, stage, store, commit, announce, onEditText } = options;
  const text = kit.text(SELECTION_TEXT);
  const bar = buildFloatBar(kit, stage, text.shape);

  const selectedIds = (): ReadonlyArray<string> => store.get().selectedIds;
  /** For what only one shape can do. */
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
  const front = bar.addButton(main, 'bringToFront', text.bringToFront, () => {
    if (areInFront(store.get(), selectedIds())) return;
    store.update((current) => bringShapesToFront(current, selectedIds()));
    commit();
    announce(text.broughtToFront);
  });
  bar.addButton(main, 'duplicate', text.duplicate, () => {
    const { length: count } = selectedIds();
    store.update((current) => duplicateShapes(current, selectedIds()));
    commit();
    announce(count > 1 ? fillIn(text.copiedSeveral, { count }) : text.copied);
  });
  const position = keyboardOnly(
    bar.addButton(main, 'position', text.position, () => options.onPosition(position)),
  );
  position.setAttribute('aria-haspopup', 'dialog');
  bar.addButton(main, 'delete', text.delete, () => {
    store.update((current) => deleteShapes(current, selectedIds()));
    commit();
    announce(text.deleted);
  });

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
    update(shapes, bounds) {
      const { container } = bar;
      if (!bounds && container.contains(document.activeElement)) options.moveFocusOut();
      container.hidden = bounds === null;
      if (!bounds) return;
      const shape = shapes.length === 1 ? shapes[0] : undefined;
      const { wrapWidth } = shape?.kind === 'text' ? shape : {};
      flip.hidden = !shape || !mirrors(shape);
      widthGroup.hidden = shape?.kind !== 'text';
      editGroup.hidden = shape?.kind !== 'text' || onEditText === undefined;
      fixed.setAttribute('aria-pressed', String(wrapWidth !== undefined));
      position.hidden = !shape || !hasFields(shape);
      // Not `disabled`: that would drop keyboard focus once it's pressed.
      front.setAttribute('aria-disabled', String(areInFront(store.get(), selectedIds())));
      container.setAttribute('aria-label', shape ? text.shape : text.shapes);
      bar.place(bounds);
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
