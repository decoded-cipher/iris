import { eraseShapesAlong } from 'inovus-iris-core';
import type { DragHandlers } from '../../dom/pointer-drag.js';
import type { ToolGestureContext } from './tools.js';

/** Eraser radius in CSS pixels; matches the round cursor in annotate.css. */
const ERASER_RADIUS = 10;

/** Rub out every shape the pointer passes over; one drag is one undo step. */
export function startEraseGesture(
  ctx: ToolGestureContext,
  origin: PointerEvent,
  scale: number,
): DragHandlers {
  const radius = ERASER_RADIUS / scale;
  const initial = ctx.store.get().shapes;
  let last = ctx.toImageSpace(origin);
  ctx.store.update((current) => eraseShapesAlong(current, last, last, radius));
  return {
    onMove(point) {
      const here = ctx.toImageSpace(point);
      ctx.store.update((current) => eraseShapesAlong(current, last, here, radius));
      last = here;
    },
    onCommit() {
      if (ctx.store.get().shapes !== initial) ctx.commit();
    },
    onCancel() {
      ctx.store.update((current) => ({ ...current, shapes: initial }));
    },
  };
}
