/** Turning shapes about the middle of their box. */

import type { Point, Rect } from '../../geometry/rect.js';
import { boundingBoxOf } from './geometry.js';
import type { Shape, TextShape } from './state.js';

/** Degrees clockwise. Lines and drawn strokes carry their angle in their points. */
export function rotationOf(shape: Shape): number {
  return 'rotation' in shape ? (shape.rotation ?? 0) : 0;
}

/** Turn `point` clockwise about `center`. */
export function rotateAbout(point: Point, center: Point, degrees: number): Point {
  if (!degrees) return point;
  const theta = (degrees * Math.PI) / 180;
  const cos = Math.cos(theta);
  const sin = Math.sin(theta);
  const dx = point.x - center.x;
  const dy = point.y - center.y;
  return { x: center.x + dx * cos - dy * sin, y: center.y + dx * sin + dy * cos };
}

export function centerOf(box: Rect): Point {
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** The corners of a box turned about its middle: top-left, top-right, bottom-right, bottom-left. */
export function rotatedCorners(box: Rect, degrees: number): readonly [Point, Point, Point, Point] {
  const center = centerOf(box);
  const right = box.x + box.width;
  const bottom = box.y + box.height;
  return [
    rotateAbout({ x: box.x, y: box.y }, center, degrees),
    rotateAbout({ x: right, y: box.y }, center, degrees),
    rotateAbout({ x: right, y: bottom }, center, degrees),
    rotateAbout({ x: box.x, y: bottom }, center, degrees),
  ];
}

/**
 * Change a text. A turned one is moved so its first corner stays put: it turns about
 * its middle, which shifts whenever its size changes.
 */
export function reviseText(shape: TextShape, change: Partial<TextShape>): TextShape {
  const next = { ...shape, ...change };
  if (!shape.rotation) return next;
  const [before] = rotatedCorners(boundingBoxOf(shape), shape.rotation);
  const [after] = rotatedCorners(boundingBoxOf(next), shape.rotation);
  return { ...next, x: next.x + before.x - after.x, y: next.y + before.y - after.y };
}
