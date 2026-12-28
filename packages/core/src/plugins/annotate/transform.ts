/** Turning and scaling shapes together, as if they were one picture. */

import type { Point, Rect } from '../../geometry/rect.js';
import { boundingBoxOf, boxAround } from './geometry.js';
import { centerOf, rotateAbout, rotatedCorners, rotationOf } from './rotate.js';
import {
  EMOJI_MAX_SIZE,
  EMOJI_MIN_SIZE,
  isLine,
  normalizeAngle,
  type Shape,
  STICKER_MIN_SIZE,
  TEXT_MIN_SIZE,
  translateShape,
} from './state.js';

/** How far a line reaches outside its points. An outline is centred on its box, so it has none. */
export function reachOf(shape: Shape): number {
  return isLine(shape) ? shape.strokeWidth / 2 : 0;
}

/** The upright box around shapes as they are drawn. */
export function boundsOf(shapes: ReadonlyArray<Shape>): Rect {
  return boxAround(
    shapes.flatMap((shape) => {
      const { x, y, width, height } = boundingBoxOf(shape);
      const reach = reachOf(shape);
      const box = {
        x: x - reach,
        y: y - reach,
        width: width + reach * 2,
        height: height + reach * 2,
      };
      return rotatedCorners(box, rotationOf(shape));
    }),
  );
}

/** Turn a shape clockwise about a point. */
export function turnShape(shape: Shape, degrees: number, about: Point): Shape {
  if (!degrees) return shape;
  const turned = movePoints(shape, (point) => rotateAbout(point, about, degrees));
  return isLine(turned)
    ? turned
    : { ...turned, rotation: normalizeAngle(rotationOf(shape) + degrees) };
}

/**
 * Scale shapes about a point, all by the same amount: `scale`, or as near to it as the
 * smallest and largest sizes allow. `unit` is `AnnotateState.unit`.
 */
export function scaleShapes(
  shapes: ReadonlyArray<Shape>,
  scale: number,
  about: Point,
  unit = 1,
): ReadonlyArray<Shape> {
  const limits = shapes.map((shape) => limitsOf(shape, unit));
  const least = Math.max(...limits.map(({ least }) => Math.min(1, least)));
  const most = Math.min(...limits.map(({ most }) => Math.max(1, most)));
  const factor = Math.min(most, Math.max(least, scale));
  return shapes.map((shape) =>
    movePoints(resized(shape, factor), (point) => ({
      x: about.x + (point.x - about.x) * factor,
      y: about.y + (point.y - about.y) * factor,
    })),
  );
}

/** Move the points of a line, or the middle of a box. */
function movePoints(shape: Shape, move: (point: Point) => Point): Shape {
  switch (shape.kind) {
    case 'arrow': {
      const start = move({ x: shape.x1, y: shape.y1 });
      const end = move({ x: shape.x2, y: shape.y2 });
      return { ...shape, x1: start.x, y1: start.y, x2: end.x, y2: end.y };
    }
    case 'path':
    case 'freehand':
    case 'highlight':
      return { ...shape, points: shape.points.map(move) };
    default: {
      const middle = centerOf(boundingBoxOf(shape));
      const to = move(middle);
      return translateShape(shape, to.x - middle.x, to.y - middle.y);
    }
  }
}

/** The sizes of a shape times `factor`, with its points or its middle where they were. */
function resized(shape: Shape, factor: number): Shape {
  const before = centerOf(boundingBoxOf(shape));
  const next = withSizes(shape, factor);
  if (next === shape) return shape;
  const after = centerOf(boundingBoxOf(next));
  return translateShape(next, before.x - after.x, before.y - after.y);
}

function withSizes(shape: Shape, factor: number): Shape {
  if (factor === 1) return shape;
  switch (shape.kind) {
    case 'text':
      return {
        ...shape,
        fontSize: shape.fontSize * factor,
        ...(shape.wrapWidth === undefined ? {} : { wrapWidth: shape.wrapWidth * factor }),
      };
    case 'emoji':
      return { ...shape, size: shape.size * factor };
    case 'sticker':
      return { ...shape, width: shape.width * factor, height: shape.height * factor };
    case 'rect':
    case 'ellipse':
      return {
        ...shape,
        width: shape.width * factor,
        height: shape.height * factor,
        strokeWidth: shape.strokeWidth * factor,
      };
    default:
      return { ...shape, strokeWidth: shape.strokeWidth * factor };
  }
}

function limitsOf(shape: Shape, unit: number): { least: number; most: number } {
  const most = Number.POSITIVE_INFINITY;
  switch (shape.kind) {
    case 'text':
      return { least: TEXT_MIN_SIZE / shape.fontSize, most };
    case 'emoji':
      return { least: EMOJI_MIN_SIZE / shape.size, most: (EMOJI_MAX_SIZE * unit) / shape.size };
    case 'sticker':
      return { least: STICKER_MIN_SIZE / Math.min(shape.width, shape.height), most };
    case 'rect':
    case 'ellipse':
      return { least: 1 / Math.min(shape.width, shape.height), most };
    default: {
      const { width, height } = boundingBoxOf(shape);
      return { least: 1 / Math.max(1, width, height), most };
    }
  }
}
