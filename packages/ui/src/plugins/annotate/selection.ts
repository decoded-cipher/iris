/** What selected drawings show: an outline and handles, or just the end points for a line. */

import {
  type ArrowShape,
  boundingBoxOf,
  boundsOf,
  centerOf,
  isLine,
  type LineShape,
  normalizeAngle,
  type Point,
  type Rect,
  replaceShapes,
  rotationOf,
  type Shape,
  selectedShapesOf,
  turnShape,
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
import { resizeFromCorner, scaleFromCorner } from './uniform-resize.js';

export type ScreenBounds = ReturnType<typeof selectionBounds>;

export interface SelectionLayer {
  /** Show what is selected. Gives where that is on screen with its handles, or null for nothing. */
  update(shapes: ReadonlyArray<Shape>, viewport: Viewport): ScreenBounds | null;
  destroy(): void;
}

export function buildSelectionLayer(
  kit: Kit,
  host: HTMLElement,
  ctx: ToolGestureContext,
  /** The outline changed without the drawings: call `update` again. */
  redraw: () => void,
): SelectionLayer {
  /** While drawings without an angle of their own turn: their box as it was, and how far it is. */
  let turning: { readonly box: Rect; readonly rotation: number } | null = null;

  /** Run a drag on the selected shapes as they were when the drag began. */
  function edit(
    change: (
      initial: ReadonlyArray<Shape>,
      image: Point,
      shiftKey: boolean,
    ) => ReadonlyArray<Shape>,
  ): DragHandlers | null {
    const initial = selectedShapesOf(ctx.store.get());
    if (initial.length === 0) return null;
    let moved = false;
    function settle(): void {
      if (!turning) return;
      turning = null;
      redraw();
    }
    return {
      onMove(point) {
        moved = true;
        const next = change(initial, ctx.toImageSpace(point), point.shiftKey);
        ctx.store.update((current) => replaceShapes(current, next));
      },
      onCommit() {
        settle();
        if (moved) ctx.commit();
      },
      onCancel() {
        ctx.store.update((current) => replaceShapes(current, initial));
        settle();
      },
    };
  }

  function startTurn(): DragHandlers | null {
    const selected = selectedShapesOf(ctx.store.get());
    const own = onlyBoxOf(selected);
    const box = own ? boundingBoxOf(own) : boundsOf(selected);
    const middle = centerOf(box);
    return edit((initial, image, shiftKey) => {
      const step = shiftKey ? 15 : 1;
      const rotation = normalizeAngle(Math.round(rotationToward(middle, image) / step) * step);
      if (own) return [{ ...own, rotation }];
      turning = { box, rotation };
      return initial.map((shape) => turnShape(shape, rotation, middle));
    });
  }

  const box = buildBoxHandles({
    kit,
    host,
    onCorner: (corner) =>
      edit((shapes, image) => {
        const { unit } = ctx.store.get();
        const own = onlyBoxOf(shapes);
        return own
          ? [resizeFromCorner(own, corner, image, unit)]
          : scaleFromCorner(shapes, corner, image, unit);
      }),
    onRotate: startTurn,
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
      edit((shapes, image) => shapes.map((shape) => moveEnd(shape, end, image))),
    );
    return { end, handle, detach };
  });
  const pathHandles = buildPathHandles(kit, host, ctx);

  return {
    update(shapes, viewport) {
      const shape = shapes.length === 1 ? shapes[0] : undefined;
      const still = selectedBoxOf(shapes);
      const outlined = still && { ...still, ...turning };
      box.update(shapes.length > 0 ? outlined : null, viewport);
      pathHandles.update(shape?.kind === 'path' ? shape : null, viewport);
      for (const { end, handle } of ends) {
        const line = shape?.kind === 'arrow' ? shape : null;
        handle.style.display = line ? '' : 'none';
        if (!line) continue;
        const at = endOf(line, end);
        handle.style.left = `${viewport.displayRect.x + at.x * viewport.scale}px`;
        handle.style.top = `${viewport.displayRect.y + at.y * viewport.scale}px`;
      }
      return shapes.length > 0 ? boundsOnScreen(shapes, viewport, outlined) : null;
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

/** The shape when it is alone and has an angle and a size of its own. */
function onlyBoxOf(shapes: ReadonlyArray<Shape>): Exclude<Shape, LineShape> | null {
  const [shape] = shapes;
  return shape && shapes.length === 1 && !isLine(shape) ? shape : null;
}

/** The box to outline, or `null` for one line, which only shows its ends. */
function selectedBoxOf(shapes: ReadonlyArray<Shape>): SelectedBox | null {
  const own = onlyBoxOf(shapes);
  if (own) {
    // The size of a text follows its letters, so one corner to scale them is enough.
    const isFree = own.kind === 'text' && own.wrapWidth === undefined;
    return {
      box: boundingBoxOf(own),
      rotation: rotationOf(own),
      corners: isFree ? ONE_CORNER : CORNERS,
      turns: true,
    };
  }
  const [shape] = shapes;
  if (shapes.length === 1 && shape?.kind === 'arrow') return null;
  // The points of a path would be in the way of the corners.
  const corners = shapes.length === 1 && shape?.kind === 'path' ? [] : CORNERS;
  return { box: boundsOf(shapes), rotation: 0, corners, turns: true };
}

/** On-screen bounds of drawings with their handles. */
export function boundsOnScreen(
  shapes: ReadonlyArray<Shape>,
  viewport: Viewport,
  outlined = selectedBoxOf(shapes),
): ScreenBounds {
  return selectionBounds(
    outlined ?? { box: boundsOf(shapes), rotation: 0, corners: [], turns: false },
    viewport,
  );
}

function endOf(line: ArrowShape, end: 'start' | 'end'): Point {
  return end === 'start' ? { x: line.x1, y: line.y1 } : { x: line.x2, y: line.y2 };
}

function moveEnd(shape: Shape, end: 'start' | 'end', { x, y }: Point): Shape {
  if (shape.kind !== 'arrow') return shape;
  return end === 'start' ? { ...shape, x1: x, y1: y } : { ...shape, x2: x, y2: y };
}
