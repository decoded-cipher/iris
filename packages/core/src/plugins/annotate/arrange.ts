/** Duplicating, reordering and erasing shapes already on the canvas. */

import type { Point } from '../../geometry/rect.js';
import { boundingBoxOf } from './geometry.js';
import { hitTest } from './hit-test.js';
import { type AnnotateState, addShape, findShape, mintShapeId, translateShape } from './state.js';

/** Add a copy of the shape beside it, on top and selected. */
export function duplicateShape(state: AnnotateState, id: string): AnnotateState {
  const shape = findShape(state, id);
  if (!shape) return state;
  const { width, height } = state.imageSize;
  const step = Math.max(12, Math.round(Math.min(width, height) * 0.03));
  const box = boundingBoxOf(shape);
  // Step back towards the middle when the copy would leave the picture.
  const dx = box.x + box.width + step > width ? -step : step;
  const dy = box.y + box.height + step > height ? -step : step;
  const minted = mintShapeId(state);
  return {
    ...addShape(state, { ...translateShape(shape, dx, dy), id: minted.id }),
    nextShapeNumber: minted.nextShapeNumber,
  };
}

export function bringShapeToFront(state: AnnotateState, id: string): AnnotateState {
  const shape = findShape(state, id);
  if (!shape || state.shapes.at(-1) === shape) return state;
  return { ...state, shapes: [...state.shapes.filter((other) => other !== shape), shape] };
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
  const selectedId = shapes.some((shape) => shape.id === state.selectedId)
    ? state.selectedId
    : null;
  return { ...state, shapes, selectedId };
}
