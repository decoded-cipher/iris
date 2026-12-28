/**
 * Resizing shapes by a corner. They carry a `rotation` (degrees, clockwise) about their box
 * centre, while `boundingBoxOf` returns the unrotated box. Everything here
 * therefore works in two frames: image space (what the pointer reports and
 * what the handles are drawn in) and the shape's local frame (the box with the
 * rotation undone about its original centre).
 */

import {
  boundingBoxOf,
  boundsOf,
  EMOJI_MAX_SIZE,
  EMOJI_MIN_SIZE,
  type EmojiShape,
  type Rect,
  reviseText,
  rotateAbout,
  type Shape,
  STICKER_MIN_SIZE,
  type StickerShape,
  scaleShapes,
  TEXT_MIN_SIZE,
  type TextShape,
  type Point as Vec,
} from 'iris-editor-core';
import type { Corner } from '../../dom/box-handles.js';

interface CornerDrag {
  /** Sign (+1/-1) of the dragged corner along each local axis, relative to the centre. */
  readonly dragSignX: number;
  readonly dragSignY: number;
  /** Pointer minus the anchor corner, in the shape's unrotated local frame. */
  readonly local: Vec;
  /** Image-space position of the anchor corner; it must not move during the drag. */
  readonly anchorWorld: Vec;
}

function cornerDrag(box: Rect, rotation: number, direction: Corner, image: Vec): CornerDrag {
  const center = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const dragSignX = direction === 'tr' || direction === 'br' ? 1 : -1;
  const dragSignY = direction === 'bl' || direction === 'br' ? 1 : -1;
  const anchorLocal = {
    x: center.x - (dragSignX * box.width) / 2,
    y: center.y - (dragSignY * box.height) / 2,
  };
  const pointerLocal = rotateAbout(image, center, -rotation);
  return {
    dragSignX,
    dragSignY,
    local: { x: pointerLocal.x - anchorLocal.x, y: pointerLocal.y - anchorLocal.y },
    anchorWorld: rotateAbout(anchorLocal, center, rotation),
  };
}

/**
 * How large the box is to become along its diagonal, as a multiple. Following the diagonal
 * keeps the dragged corner by the pointer for any drag, so a narrow strip never overshoots.
 */
function alongDiagonal(drag: CornerDrag, { width, height }: Rect): number {
  const across = drag.dragSignX * drag.local.x;
  const down = drag.dragSignY * drag.local.y;
  return (across * width + down * height) / (width ** 2 + height ** 2);
}

/**
 * Top-left of a `width` x `height` box rotated by `rotation` about its own
 * centre, positioned so the corner opposite the drag stays on `anchorWorld`.
 */
function anchoredOrigin(drag: CornerDrag, width: number, height: number, rotation: number): Vec {
  // Centre to anchor corner in the new box's local frame, then into image space.
  const offset = rotateAbout(
    { x: (-drag.dragSignX * width) / 2, y: (-drag.dragSignY * height) / 2 },
    { x: 0, y: 0 },
    rotation,
  );
  return {
    x: drag.anchorWorld.x - offset.x - width / 2,
    y: drag.anchorWorld.y - offset.y - height / 2,
  };
}

/**
 * Uniform corner resize for an emoji. The opposite corner stays fixed on
 * screen and the side follows the larger local pointer delta, clamped to the
 * emoji size range.
 */
export function resizeEmojiFromCorner(
  shape: EmojiShape,
  direction: Corner,
  image: Vec,
  unit = 1,
): EmojiShape {
  const box = { x: shape.x, y: shape.y, width: shape.size, height: shape.size };
  const drag = cornerDrag(box, shape.rotation, direction, image);
  const dx = drag.dragSignX * drag.local.x;
  const dy = drag.dragSignY * drag.local.y;
  const size = Math.min(
    EMOJI_MAX_SIZE * unit,
    Math.max(EMOJI_MIN_SIZE, Math.round(Math.max(dx, dy))),
  );
  const origin = anchoredOrigin(drag, size, size, shape.rotation);
  return { ...shape, x: origin.x, y: origin.y, size };
}

/** Aspect-locked corner resize for a sticker. The opposite corner stays fixed on screen. */
export function resizeStickerFromCorner(
  shape: StickerShape,
  direction: Corner,
  image: Vec,
): StickerShape {
  const box = { x: shape.x, y: shape.y, width: shape.width, height: shape.height };
  const drag = cornerDrag(box, shape.rotation, direction, image);
  const minScale = STICKER_MIN_SIZE / Math.min(shape.width, shape.height);
  const scale = Math.max(minScale, alongDiagonal(drag, box));
  // Unrounded on purpose: rounding each step would drift the aspect ratio.
  const width = shape.width * scale;
  const height = shape.height * scale;
  const origin = anchoredOrigin(drag, width, height, shape.rotation);
  return { ...shape, x: origin.x, y: origin.y, width, height };
}

/** Drag a corner freely; pulling past the opposite one turns the box inside out. */
export function resizeBoxFromCorner<T extends Rect & { readonly rotation?: number }>(
  shape: T,
  direction: Corner,
  image: Vec,
): T {
  const rotation = shape.rotation ?? 0;
  const { local, anchorWorld } = cornerDrag(shape, rotation, direction, image);
  const width = Math.max(1, Math.abs(local.x));
  const height = Math.max(1, Math.abs(local.y));
  const toMiddle = rotateAbout({ x: local.x / 2, y: local.y / 2 }, { x: 0, y: 0 }, rotation);
  return {
    ...shape,
    x: anchorWorld.x + toMiddle.x - width / 2,
    y: anchorWorld.y + toMiddle.y - height / 2,
    width,
    height,
  };
}

/** Scales the letters, or sets how wide the lines are when the text has a fixed width. */
export function resizeTextFromCorner(shape: TextShape, direction: Corner, image: Vec): TextShape {
  const rotation = shape.rotation ?? 0;
  const box = boundingBoxOf(shape);
  const drag = cornerDrag(box, rotation, direction, image);
  const next: TextShape =
    shape.wrapWidth === undefined
      ? {
          ...shape,
          fontSize: Math.max(TEXT_MIN_SIZE, Math.round(shape.fontSize * alongDiagonal(drag, box))),
        }
      : { ...shape, wrapWidth: Math.max(shape.fontSize, drag.dragSignX * drag.local.x) };
  const { width, height } = boundingBoxOf(next);
  return { ...next, ...anchoredOrigin(drag, width, height, rotation) };
}

/** A drag of a corner on any shape that has corners. */
export function resizeFromCorner(shape: Shape, direction: Corner, image: Vec, unit = 1): Shape {
  switch (shape.kind) {
    case 'rect':
      return resizeBoxFromCorner(shape, direction, image);
    case 'ellipse':
      return resizeBoxFromCorner(shape, direction, image);
    case 'text':
      return resizeTextFromCorner(shape, direction, image);
    case 'emoji':
      return resizeEmojiFromCorner(shape, direction, image, unit);
    case 'sticker':
      return resizeStickerFromCorner(shape, direction, image);
    default:
      return shape;
  }
}

/** Scale shapes together, line widths included, away from the corner opposite the dragged one. */
export function scaleFromCorner(
  shapes: ReadonlyArray<Shape>,
  direction: Corner,
  image: Vec,
  unit = 1,
): ReadonlyArray<Shape> {
  const box = boundsOf(shapes);
  const drag = cornerDrag(box, 0, direction, image);
  return scaleShapes(shapes, alongDiagonal(drag, box), drag.anchorWorld, unit);
}

/** Keep the text's width as it is now, or let it follow the letters again. */
export function toggleFixedWidth(shape: TextShape): TextShape {
  const wrapWidth = shape.wrapWidth === undefined ? boundingBoxOf(shape).width : undefined;
  return reviseText(shape, { wrapWidth });
}
