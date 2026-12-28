/**
 * Where the picture sits after flip, rotate, crop and frame, and how drawings
 * and redactions follow it when any of those change.
 */

import type { Point, Rect, Size } from '../geometry/rect.js';
import { boundingBoxOf } from '../plugins/annotate/geometry.js';
import { centerOf } from '../plugins/annotate/rotate.js';
import { normalizeAngle, type Shape, translateShape } from '../plugins/annotate/state.js';
import { cropPixels } from '../plugins/crop/bake.js';
import type { FlipState } from '../plugins/flip/state.js';
import { frameInsets } from '../plugins/frame/bake.js';
import type { FrameState } from '../plugins/frame/state.js';
import type { RedactRegion } from '../plugins/redact/state.js';
import { rotatedOutputSize } from '../plugins/rotate/output-size.js';
import { effectiveAngleDeg, type RotateState } from '../plugins/rotate/state.js';

export interface Placement {
  readonly source: Size;
  readonly flip: FlipState;
  readonly rotate: RotateState;
  /** The kept part of the turned picture, in whole pixels. It may reach outside. */
  readonly crop: Rect;
  /** Where the kept part starts inside the frame. */
  readonly inset: Point;
  /** Size of the kept part with its frame. */
  readonly size: Size;
}

export interface PlacementInput {
  readonly source: Size;
  readonly flip: FlipState;
  readonly rotate: RotateState;
  /** Omit for the whole picture. */
  readonly crop?: Rect | undefined;
  readonly frame?: FrameState | undefined;
}

export function placementOf(input: PlacementInput): Placement {
  const { source, flip, rotate, frame } = input;
  const turned = rotatedOutputSize(source, rotate);
  const crop = cropPixels(input.crop ?? { x: 0, y: 0, ...turned }, turned);
  const inset = frameInsets(frame?.presetId ?? 'none', crop.width, crop.height);
  return {
    source: { width: source.width, height: source.height },
    flip,
    rotate,
    crop,
    inset: { x: inset.left, y: inset.top },
    size: {
      width: crop.width + inset.left + inset.right,
      height: crop.height + inset.top + inset.bottom,
    },
  };
}

export function samePlacement(a: Placement, b: Placement): boolean {
  return a === b || JSON.stringify(a) === JSON.stringify(b);
}

/** `x' = a·x + c·y + e`, `y' = b·x + d·y + f`. */
interface Matrix {
  readonly a: number;
  readonly b: number;
  readonly c: number;
  readonly d: number;
  readonly e: number;
  readonly f: number;
}

/** Source pixels to placed pixels. */
export function placementMatrix({ source, flip, rotate, crop, inset }: Placement): Matrix {
  const { cos, sin } = turn(effectiveAngleDeg(rotate));
  const sx = flip.horizontal ? -1 : 1;
  const sy = flip.vertical ? -1 : 1;
  const [a, b, c, d] = [cos * sx, sin * sx, -sin * sy, cos * sy];
  const turned = rotatedOutputSize(source, rotate);
  return {
    a,
    b,
    c,
    d,
    e: turned.width / 2 - (a * source.width + c * source.height) / 2 - crop.x + inset.x,
    f: turned.height / 2 - (b * source.width + d * source.height) / 2 - crop.y + inset.y,
  };
}

/** Exact for quarter turns, so turning back and forth never drifts. */
function turn(degrees: number): { cos: number; sin: number } {
  const quarter = normalizeAngle(degrees) / 90;
  if (Number.isInteger(quarter)) {
    return { cos: [1, 0, -1, 0][quarter] ?? 1, sin: [0, 1, 0, -1][quarter] ?? 0 };
  }
  const radians = (degrees * Math.PI) / 180;
  return { cos: Math.cos(radians), sin: Math.sin(radians) };
}

/** From one placement's pixels to another's. */
function matrixBetween(from: Placement, to: Placement): Matrix {
  const m = placementMatrix(from);
  const n = placementMatrix(to);
  // The linear part is a rotation with an optional mirror, so its inverse is its transpose.
  const a = n.a * m.a + n.c * m.c;
  const b = n.b * m.a + n.d * m.c;
  const c = n.a * m.b + n.c * m.d;
  const d = n.b * m.b + n.d * m.d;
  return { a, b, c, d, e: n.e - a * m.e - c * m.f, f: n.f - b * m.e - d * m.f };
}

const apply = (m: Matrix, { x, y }: Point): Point => ({
  x: m.a * x + m.c * y + m.e,
  y: m.b * x + m.d * y + m.f,
});

/**
 * Move a drawing with the picture. Lines and strokes follow it exactly. Boxes,
 * text, emoji and stickers keep their centre on the same spot and stay level.
 */
export function moveShape(shape: Shape, from: Placement, to: Placement): Shape {
  if (samePlacement(from, to)) return shape;
  const box = boundingBoxOf(shape);
  const centre = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  if (isOnFrame(centre, from)) {
    // A caption on the frame belongs to the frame, not to the picture.
    const x = (centre.x / from.size.width) * to.size.width;
    const y = (centre.y / from.size.height) * to.size.height;
    return translateShape(shape, x - centre.x, y - centre.y);
  }
  const m = matrixBetween(from, to);
  const at = apply(m, centre);
  const mirrored = m.a * m.d - m.b * m.c < 0;
  switch (shape.kind) {
    case 'rect':
    case 'ellipse': {
      const sideways = Math.abs(m.b) > Math.abs(m.a);
      const width = sideways ? shape.height : shape.width;
      const height = sideways ? shape.width : shape.height;
      return {
        ...shape,
        x: at.x - width / 2,
        y: at.y - height / 2,
        width,
        height,
        ...(shape.rotation && mirrored ? { rotation: normalizeAngle(-shape.rotation) } : {}),
      };
    }
    case 'emoji':
    case 'sticker':
      return {
        ...shape,
        x: at.x - box.width / 2,
        y: at.y - box.height / 2,
        rotation: mirrored ? normalizeAngle(-shape.rotation) : shape.rotation,
      };
    case 'text': {
      const { textAlign } = shape;
      const swapped = textAlign === 'left' ? 'right' : textAlign === 'right' ? 'left' : textAlign;
      return {
        ...shape,
        x: at.x - box.width / 2,
        y: at.y - box.height / 2,
        textAlign: mirrored && m.a < 0 ? swapped : textAlign,
        ...(shape.rotation && mirrored ? { rotation: normalizeAngle(-shape.rotation) } : {}),
      };
    }
    case 'arrow': {
      const start = apply(m, { x: shape.x1, y: shape.y1 });
      const end = apply(m, { x: shape.x2, y: shape.y2 });
      return { ...shape, x1: start.x, y1: start.y, x2: end.x, y2: end.y };
    }
    case 'path':
    case 'freehand':
    case 'highlight':
      return { ...shape, points: shape.points.map((point) => apply(m, point)) };
  }
}

/** Whether a point is on the space a frame adds around the picture. */
export function isOnFrame({ x, y }: Point, { inset, crop }: Placement): boolean {
  if (inset.x === 0 && inset.y === 0) return false;
  return x < inset.x || y < inset.y || x > inset.x + crop.width || y > inset.y + crop.height;
}

/** Move a redaction with the picture, turning it too, so it keeps covering the same content. */
export function moveRegion(region: RedactRegion, from: Placement, to: Placement): RedactRegion {
  if (samePlacement(from, to)) return region;
  const m = matrixBetween(from, to);
  const at = apply(m, centerOf(region));
  const { rotation = 0, ...rest } = region;
  const mirrored = m.a * m.d - m.b * m.c < 0;
  // A box looks the same upside down, so in a mirror only its tilt changes sides.
  const side = mirrored && m.a < 0 ? -1 : 1;
  const turned = (Math.atan2(m.b * side, m.a * side) * 180) / Math.PI;
  const angle = normalizeAngle(turned + (mirrored ? -rotation : rotation));
  const quarter = Math.round(angle / 90);
  // Exact numbers for quarter turns, and no rotation at all for an upright box.
  const upright = Math.abs(angle - quarter * 90) < 1e-6;
  const sideways = upright && quarter % 2 === 1;
  const width = sideways ? region.height : region.width;
  const height = sideways ? region.width : region.height;
  return {
    ...rest,
    x: at.x - width / 2,
    y: at.y - height / 2,
    width,
    height,
    ...(upright ? {} : { rotation: angle }),
  };
}
