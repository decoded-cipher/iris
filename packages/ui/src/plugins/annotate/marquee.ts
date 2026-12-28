import {
  boundingBoxOf,
  normaliseRectExtent,
  type Rect,
  type Shape,
  selectShape,
} from 'iris-editor-core';
import type { DragHandlers } from '../../dom/pointer-drag.js';
import { CLICK_SLOP, onScreen, type ToolGestureContext } from './tools.js';

/** Drag a frame over the picture to select the topmost drawing it touches; a click deselects. */
export function startMarqueeGesture(
  ctx: ToolGestureContext,
  event: PointerEvent,
  show: (marquee: Rect | null) => void,
): DragHandlers {
  const start = ctx.toImageSpace(event);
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
      const hit = clicked ? undefined : topmostTouching(ctx.store.get().shapes, marquee());
      ctx.store.update((current) => selectShape(current, hit?.id ?? null));
    },
    onCancel: () => show(null),
  };
}

function topmostTouching(shapes: ReadonlyArray<Shape>, marquee: Rect): Shape | undefined {
  return [...shapes].reverse().find((shape) => {
    const box = boundingBoxOf(shape);
    return (
      box.x <= marquee.x + marquee.width &&
      box.x + box.width >= marquee.x &&
      box.y <= marquee.y + marquee.height &&
      box.y + box.height >= marquee.y
    );
  });
}
