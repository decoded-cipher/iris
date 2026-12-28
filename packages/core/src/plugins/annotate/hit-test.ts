import type { Point, Rect } from '../../geometry/rect.js';
import { boundingBoxOf, boxAround } from './geometry.js';
import { centerOf, rotateAbout, rotatedCorners, rotationOf } from './rotate.js';
import { assertNever, type Shape } from './state.js';

/** Picking margin added to every stroked-shape hit-test, in image-space pixels. */
export const PICK_TOLERANCE = 4;

/** Find the topmost shape under `point` (image-space). Iterates back-to-front. */
export function pickShape(
  shapes: ReadonlyArray<Shape>,
  point: Point,
  pickTolerance = PICK_TOLERANCE,
): Shape | undefined {
  for (let i = shapes.length - 1; i >= 0; i--) {
    const shape = shapes[i];
    if (shape && hitTest(shape, point, pickTolerance)) return shape;
  }
  return undefined;
}

/** `pickTolerance` widens stroked shapes; the eraser passes its radius. */
export function hitTest(shape: Shape, pressed: Point, pickTolerance = PICK_TOLERANCE): boolean {
  const rotation = rotationOf(shape);
  const point = rotation
    ? rotateAbout(pressed, centerOf(boundingBoxOf(shape)), -rotation)
    : pressed;
  switch (shape.kind) {
    case 'text':
      // Picks anywhere inside the (filled) box.
      return pointInRect(point, boundingBoxOf(shape));
    case 'emoji':
    case 'sticker':
      return pointInRect(point, boundingBoxOf(shape));
    case 'rect': {
      const reach = shape.strokeWidth / 2 + pickTolerance;
      if (!pointInRect(point, expandRect(normaliseBox(shape), reach))) return false;
      // Without a fill only the outline picks.
      return (
        shape.fillColor !== null || !pointInRect(point, expandRect(normaliseBox(shape), -reach))
      );
    }
    case 'ellipse': {
      const box = normaliseBox(shape);
      const rx = box.width / 2;
      const ry = box.height / 2;
      const cx = box.x + rx;
      const cy = box.y + ry;
      if (rx <= 0 || ry <= 0) return false;
      const nx = (point.x - cx) / rx;
      const ny = (point.y - cy) / ry;
      const r2 = nx * nx + ny * ny;
      const tolerance = (shape.strokeWidth / 2 + pickTolerance) / Math.min(rx, ry);
      if (shape.fillColor !== null) return r2 <= (1 + tolerance) ** 2;
      return r2 <= (1 + tolerance) ** 2 && r2 >= Math.max(0, 1 - tolerance) ** 2;
    }
    case 'arrow':
      return pointNearSegment(
        point,
        { x: shape.x1, y: shape.y1 },
        { x: shape.x2, y: shape.y2 },
        shape.strokeWidth / 2 + pickTolerance,
      );
    case 'path':
    case 'freehand':
    case 'highlight': {
      const box = boundingBoxOf(shape);
      const expanded = expandRect(box, shape.strokeWidth / 2 + pickTolerance);
      if (!pointInRect(point, expanded)) return false;
      const tolerance = shape.strokeWidth / 2 + pickTolerance;
      for (let i = 1; i < shape.points.length; i++) {
        const a = shape.points[i - 1];
        const b = shape.points[i];
        if (a && b && pointNearSegment(point, a, b, tolerance)) return true;
      }
      if (shape.points.length === 1) {
        const p = shape.points[0];
        if (!p) return false;
        const dx = p.x - point.x;
        const dy = p.y - point.y;
        return dx * dx + dy * dy <= tolerance * tolerance;
      }
      return false;
    }
    default:
      return assertNever(shape);
  }
}

/** Whether an upright rectangle touches a shape. A box counts as a whole, filled or not. */
export function touchesRect(shape: Shape, rect: Rect): boolean {
  switch (shape.kind) {
    case 'arrow':
      return lineTouches(
        [
          { x: shape.x1, y: shape.y1 },
          { x: shape.x2, y: shape.y2 },
        ],
        expandRect(rect, shape.strokeWidth / 2),
      );
    case 'path':
    case 'freehand':
    case 'highlight':
      return lineTouches(shape.points, expandRect(rect, shape.strokeWidth / 2));
    default: {
      const box = boundingBoxOf(shape);
      const rotation = rotationOf(shape);
      // They are apart if there is a gap along the sides of either one.
      const seen = rotatedCorners(rect, 0).map((point) =>
        rotateAbout(point, centerOf(box), -rotation),
      );
      return (
        overlap(boxAround(rotatedCorners(box, rotation)), rect) && overlap(box, boxAround(seen))
      );
    }
  }
}

function overlap(a: Rect, b: Rect): boolean {
  return (
    a.x <= b.x + b.width && b.x <= a.x + a.width && a.y <= b.y + b.height && b.y <= a.y + a.height
  );
}

function lineTouches(points: ReadonlyArray<Point>, rect: Rect): boolean {
  return points.some((point, index) => segmentTouches(points[index - 1] ?? point, point, rect));
}

/** Whether any of the way from `a` to `b` is inside, by what is left of it between each two sides. */
function segmentTouches(a: Point, b: Point, rect: Rect): boolean {
  let from = 0;
  let to = 1;
  const sides = [
    { start: a.x, length: b.x - a.x, low: rect.x, high: rect.x + rect.width },
    { start: a.y, length: b.y - a.y, low: rect.y, high: rect.y + rect.height },
  ];
  for (const { start, length, low, high } of sides) {
    if (length === 0) {
      if (start < low || start > high) return false;
      continue;
    }
    const [one, other] = [(low - start) / length, (high - start) / length];
    from = Math.max(from, Math.min(one, other));
    to = Math.min(to, Math.max(one, other));
  }
  return from <= to;
}

function pointInRect(
  point: Point,
  rect: { x: number; y: number; width: number; height: number },
): boolean {
  return (
    point.x >= rect.x &&
    point.y >= rect.y &&
    point.x <= rect.x + rect.width &&
    point.y <= rect.y + rect.height
  );
}

function expandRect(
  rect: { x: number; y: number; width: number; height: number },
  amount: number,
): { x: number; y: number; width: number; height: number } {
  return {
    x: rect.x - amount,
    y: rect.y - amount,
    width: rect.width + amount * 2,
    height: rect.height + amount * 2,
  };
}

function normaliseBox(shape: { x: number; y: number; width: number; height: number }): {
  x: number;
  y: number;
  width: number;
  height: number;
} {
  let { x, y, width, height } = shape;
  if (width < 0) {
    x += width;
    width = -width;
  }
  if (height < 0) {
    y += height;
    height = -height;
  }
  return { x, y, width, height };
}

function pointNearSegment(point: Point, a: Point, b: Point, tolerance: number): boolean {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) {
    const ex = point.x - a.x;
    const ey = point.y - a.y;
    return ex * ex + ey * ey <= tolerance * tolerance;
  }
  let t = ((point.x - a.x) * dx + (point.y - a.y) * dy) / len2;
  if (t < 0) t = 0;
  else if (t > 1) t = 1;
  const projX = a.x + t * dx;
  const projY = a.y + t * dy;
  const ex = point.x - projX;
  const ey = point.y - projY;
  return ex * ex + ey * ey <= tolerance * tolerance;
}
