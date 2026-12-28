/** Duplicating, reordering and erasing shapes already on the canvas. */

import type { Point } from '../../geometry/rect.js';
import { hitTest } from './hit-test.js';
import { type AnnotateState, mintShapeId, type Shape, translateShape } from './state.js';
import { boundsOf } from './transform.js';

/** Add copies beside the shapes, all moved alike, on top and selected. */
export function duplicateShapes(state: AnnotateState, ids: ReadonlyArray<string>): AnnotateState {
  const originals = state.shapes.filter(({ id }) => ids.includes(id));
  if (originals.length === 0) return state;
  const { width, height } = state.imageSize;
  const step = Math.max(12, Math.round(Math.min(width, height) * 0.03));
  const box = boundsOf(originals);
  // Step back towards the middle when the copy would leave the picture.
  const dx = box.x + box.width + step > width ? -step : step;
  const dy = box.y + box.height + step > height ? -step : step;
  let { nextShapeNumber } = state;
  const copies = originals.map((shape): Shape => {
    const minted = mintShapeId({ ...state, nextShapeNumber });
    nextShapeNumber = minted.nextShapeNumber;
    return { ...translateShape(shape, dx, dy), id: minted.id };
  });
  return {
    ...state,
    shapes: [...state.shapes, ...copies],
    selectedIds: copies.map(({ id }) => id),
    nextShapeNumber,
  };
}

/** Whether nothing else covers these shapes: they are the last ones. */
export function areInFront({ shapes }: AnnotateState, ids: ReadonlyArray<string>): boolean {
  return shapes.slice(-ids.length).every(({ id }) => ids.includes(id));
}

/** Put shapes over all others, in the order they were in. */
export function bringShapesToFront(
  state: AnnotateState,
  ids: ReadonlyArray<string>,
): AnnotateState {
  if (areInFront(state, ids)) return state;
  const isMoved = ({ id }: Shape): boolean => ids.includes(id);
  const others = state.shapes.filter((shape) => !isMoved(shape));
  return { ...state, shapes: [...others, ...state.shapes.filter(isMoved)] };
}

/**
 * Remove every shape within `radius` of the segment `from` → `to`. Sampled
 * along its length, so a fast swipe can't jump over a thin line.
 */
export function eraseShapesAlong(
  state: AnnotateState,
  from: Point,
  to: Point,
  radius: number,
): AnnotateState {
  const distance = Math.hypot(to.x - from.x, to.y - from.y);
  const steps = Math.max(1, Math.ceil(distance / Math.max(radius, 1)));
  const shapes = state.shapes.filter((shape) => {
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const point = { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
      if (hitTest(shape, point, radius)) return false;
    }
    return true;
  });
  if (shapes.length === state.shapes.length) return state;
  const selectedIds = state.selectedIds.filter((id) => shapes.some((shape) => shape.id === id));
  return { ...state, shapes, selectedIds };
}
