/** The small toolbar beside the selected shape: order, copy, exact position, delete. */

import {
  type AnnotateState,
  boundingBoxOf,
  bringShapeToFront,
  deleteShape,
  duplicateShape,
  type Shape,
  type Store,
  type Viewport,
} from 'inovus-iris-core';
import { type IconName, icon } from '../../icons.js';
import { rotateHandleOffset } from './selection.js';
import { rotatedCornerPositions } from './uniform-resize.js';

const GAP = 14;
const EDGE = 6;

export interface ShapeToolbarOptions {
  /** Positioned ancestor the toolbar is placed in. */
  readonly stage: HTMLElement;
  readonly store: Store<AnnotateState>;
  commit(): void;
  announce(message: string): void;
  /** "Position and size" was pressed. */
  onPosition(anchor: HTMLElement): void;
  /** The toolbar is hiding while it holds focus: focus a control that stays. */
  moveFocusOut(): void;
}

export interface ShapeToolbar {
  readonly positionButton: HTMLButtonElement;
  update(shape: Shape | null, viewport: Viewport): void;
  destroy(): void;
}

export function buildShapeToolbar(options: ShapeToolbarOptions): ShapeToolbar {
  const { stage, store, commit, announce } = options;
  const container = document.createElement('div');
  container.className = 'iris-shape-toolbar';
  container.setAttribute('role', 'toolbar');
  container.setAttribute('aria-label', 'Selected shape');
  container.hidden = true;

  function addButton(name: IconName, label: string, onClick: (id: string) => void) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'iris-shape-toolbar-button';
    button.dataset.action = name;
    button.title = label;
    button.setAttribute('aria-label', label);
    button.innerHTML = icon(name);
    button.addEventListener('click', () => {
      const id = store.get().selectedId;
      if (id !== null) onClick(id);
    });
    container.appendChild(button);
    return button;
  }

  const front = addButton('bringToFront', 'Bring to front', (id) => {
    if (store.get().shapes.at(-1)?.id === id) return;
    store.update((current) => bringShapeToFront(current, id));
    commit();
    announce('Brought to front.');
  });
  addButton('duplicate', 'Duplicate', (id) => {
    store.update((current) => duplicateShape(current, id));
    commit();
    announce('Copy added and selected.');
  });
  const position = addButton('position', 'Position and size', () => options.onPosition(position));
  position.setAttribute('aria-haspopup', 'dialog');
  addButton('delete', 'Delete', (id) => {
    store.update((current) => deleteShape(current, id));
    commit();
    announce('Deleted.');
  });
  stage.appendChild(container);

  return {
    positionButton: position,
    update(shape, viewport) {
      if (!shape && container.contains(document.activeElement)) options.moveFocusOut();
      container.hidden = shape === null;
      if (!shape) return;
      position.hidden = !hasFields(shape);
      // Not `disabled`: that would drop keyboard focus once it's pressed.
      front.setAttribute('aria-disabled', String(store.get().shapes.at(-1)?.id === shape.id));
      const box = displayBounds(shape, viewport);
      const { offsetWidth: width, offsetHeight: height } = container;
      const maxLeft = stage.clientWidth - width - EDGE;
      const maxTop = stage.clientHeight - height - EDGE;
      const above = box.top - GAP - height;
      const top = above >= EDGE ? above : box.bottom + GAP;
      const left = (box.left + box.right - width) / 2;
      container.style.left = `${Math.round(Math.max(EDGE, Math.min(left, maxLeft)))}px`;
      container.style.top = `${Math.round(Math.max(EDGE, Math.min(top, maxTop)))}px`;
    },
    destroy: () => container.remove(),
  };
}

/** Drawn strokes have no numbers to type; the rest do. */
function hasFields(shape: Shape): boolean {
  return shape.kind !== 'path' && shape.kind !== 'freehand' && shape.kind !== 'highlight';
}

interface Bounds {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

/** On-screen bounds of the shape together with its handles. */
function displayBounds(shape: Shape, viewport: Viewport): Bounds {
  const { x: originX, y: originY } = viewport.displayRect;
  const { scale } = viewport;
  const box = boundingBoxOf(shape);
  let points = [
    { x: box.x, y: box.y },
    { x: box.x + box.width, y: box.y + box.height },
  ];
  if (shape.kind === 'emoji' || shape.kind === 'sticker') {
    const handle = rotateHandleOffset(box.height, shape.rotation, scale);
    points = Object.values(rotatedCornerPositions(box, shape.rotation));
    points.push({
      x: box.x + box.width / 2 + handle.x / scale,
      y: box.y + box.height / 2 + handle.y / scale,
    });
  }
  const pad = 'strokeWidth' in shape ? (shape.strokeWidth / 2) * scale : 0;
  const xs = points.map((point) => originX + point.x * scale);
  const ys = points.map((point) => originY + point.y * scale);
  return {
    left: Math.min(...xs) - pad,
    right: Math.max(...xs) + pad,
    top: Math.min(...ys) - pad,
    bottom: Math.max(...ys) + pad,
  };
}
