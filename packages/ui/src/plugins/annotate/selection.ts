/** What a selected drawing shows: its outline and handles, or just its end points for lines. */

import {
  type AnnotateState,
  type ArrowShape,
  boundingBoxOf,
  centerOf,
  normalizeAngle,
  type Point,
  replaceShape,
  rotationOf,
  type Shape,
  type Viewport,
} from 'iris-editor-core';
import {
  buildBoxHandles,
  CORNERS,
  type Corner,
  rotationToward,
  type SelectedBox,
  selectionBounds,
} from '../../dom/box-handles.js';
import { attachPointerDrag, type DragHandlers } from '../../dom/pointer-drag.js';
import { SELECTION_TEXT } from '../../dom/text.js';
import type { Kit } from '../../kit.js';
import { buildPathHandles } from './path-handles.js';
import type { ToolGestureContext } from './tools.js';
import { resizeFromCorner } from './uniform-resize.js';

export interface SelectionLayer {
  /** Update the rendered handles to reflect the selected shape (or clear). */
  update(shape: Shape | null, viewport: Viewport): void;
  destroy(): void;
}

export function buildSelectionLayer(
  kit: Kit,
  host: HTMLElement,
  ctx: ToolGestureContext,
): SelectionLayer {
  /** Run a drag on the selected shape as it was when the drag began. */
  function edit(
    change: (initial: Shape, image: Point, shiftKey: boolean) => Shape,
  ): DragHandlers | null {
    const initial = selectedShapeOf(ctx.store.get());
    if (!initial) return null;
    let moved = false;
    return {
      onMove(point) {
        moved = true;
        const next = change(initial, ctx.toImageSpace(point), point.shiftKey);
        ctx.store.update((current) => replaceShape(current, next));
      },
      onCommit() {
        if (moved) ctx.commit();
      },
      onCancel: () => ctx.store.update((current) => replaceShape(current, initial)),
    };
  }

  const box = buildBoxHandles({
    kit,
    host,
    onCorner: (corner) =>
      edit((shape, image) => resizeFromCorner(shape, corner, image, ctx.store.get().unit)),
    onRotate: () => edit(turnToward),
  });
  const text = kit.text(SELECTION_TEXT);
  const ends = (['start', 'end'] as const).map((end) => {
    const handle = document.createElement('button');
    handle.type = 'button';
    handle.className = 'iris-annotate-handle';
    handle.dataset.end = end;
    handle.setAttribute('aria-label', end === 'start' ? text.moveStart : text.moveEnd);
    handle.tabIndex = -1;
    handle.style.display = 'none';
    host.append(handle);
    const detach = attachPointerDrag(handle, () =>
      edit((shape, image) => moveEnd(shape, end, image)),
    );
    return { end, handle, detach };
  });
  const pathHandles = buildPathHandles(kit, host, ctx);

  return {
    update(shape, viewport) {
      box.update(shape ? selectedBoxOf(shape) : null, viewport);
      pathHandles.update(shape?.kind === 'path' ? shape : null, viewport);
      for (const { end, handle } of ends) {
        const line = shape?.kind === 'arrow' ? shape : null;
        handle.style.display = line ? '' : 'none';
        if (!line) continue;
        const at = endOf(line, end);
        handle.style.left = `${viewport.displayRect.x + at.x * viewport.scale}px`;
        handle.style.top = `${viewport.displayRect.y + at.y * viewport.scale}px`;
      }
    },
    destroy() {
      box.destroy();
      pathHandles.destroy();
      for (const { handle, detach } of ends) {
        detach();
        handle.remove();
      }
    },
  };
}

const ONE_CORNER: ReadonlyArray<Corner> = ['br'];

/** The box to outline, or `null` for lines and paths, which only show their points. */
function selectedBoxOf(shape: Shape): SelectedBox | null {
  const box = boundingBoxOf(shape);
  const rotation = rotationOf(shape);
  switch (shape.kind) {
    case 'arrow':
    case 'path':
      return null;
    case 'freehand':
    case 'highlight':
      return { box, rotation, pad: shape.strokeWidth / 2, corners: [], turns: false };
    case 'text':
      // Its size follows the letters, so one corner to scale them is enough.
      return {
        box,
        rotation,
        corners: shape.wrapWidth === undefined ? ONE_CORNER : CORNERS,
        turns: true,
      };
    default:
      return { box, rotation, corners: CORNERS, turns: true };
  }
}

/** On-screen bounds of a drawing with its handles. */
export function boundsOnScreen(
  shape: Shape,
  viewport: Viewport,
): ReturnType<typeof selectionBounds> {
  const selected = selectedBoxOf(shape) ?? {
    box: boundingBoxOf(shape),
    rotation: 0,
    pad: 'strokeWidth' in shape ? shape.strokeWidth / 2 : 0,
    corners: [],
    turns: false,
  };
  return selectionBounds(selected, viewport);
}

/** Turn about the middle; Shift stops at every 15 degrees. */
function turnToward(shape: Shape, pointer: Point, shiftKey: boolean): Shape {
  if (
    shape.kind === 'arrow' ||
    shape.kind === 'path' ||
    shape.kind === 'freehand' ||
    shape.kind === 'highlight'
  )
    return shape;
  const angle = rotationToward(centerOf(boundingBoxOf(shape)), pointer);
  const step = shiftKey ? 15 : 1;
  return { ...shape, rotation: normalizeAngle(Math.round(angle / step) * step) };
}

function endOf(line: ArrowShape, end: 'start' | 'end'): Point {
  return end === 'start' ? { x: line.x1, y: line.y1 } : { x: line.x2, y: line.y2 };
}

function moveEnd(shape: Shape, end: 'start' | 'end', { x, y }: Point): Shape {
  if (shape.kind !== 'arrow') return shape;
  return end === 'start' ? { ...shape, x1: x, y1: y } : { ...shape, x2: x, y2: y };
}

export function selectedShapeOf(state: AnnotateState): Shape | null {
  if (state.selectedId === null) return null;
  return state.shapes.find((shape) => shape.id === state.selectedId) ?? null;
}
