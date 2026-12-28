import { normaliseRectExtent, type Rect, selectShapes, touchesRect } from 'iris-editor-core';
import type { DragHandlers } from '../../dom/pointer-drag.js';
import { isAdding } from './pick.js';
import { CLICK_SLOP, onScreen, type ToolGestureContext } from './tools.js';

/** Drag a frame over the picture to select the drawings it touches; a click deselects. */
export function startMarqueeGesture(
  ctx: ToolGestureContext,
  event: PointerEvent,
  show: (marquee: Rect | null) => void,
): DragHandlers {
  const start = ctx.toImageSpace(event);
  const adds = isAdding(event);
  let end = start;
  const marquee = (): Rect =>
    normaliseRectExtent({
      x: start.x,
      y: start.y,
      width: end.x - start.x,
      height: end.y - start.y,
    });
  return {
    onMove(point) {
      end = ctx.toImageSpace(point);
      show(marquee());
    },
    onCommit() {
      show(null);
      const clicked = Math.hypot(end.x - start.x, end.y - start.y) < onScreen(ctx, CLICK_SLOP);
      const frame = marquee();
      ctx.store.update((current) => {
        const kept = adds ? current.selectedIds : [];
        const touched = clicked ? [] : current.shapes.filter((shape) => touchesRect(shape, frame));
        return selectShapes(current, [...kept, ...touched.map(({ id }) => id)]);
      });
    },
    onCancel: () => show(null),
  };
}
