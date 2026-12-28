/**
 * Moves for the Crop screen, which edits flip, rotate and crop together.
 * The image is flipped, then rotated, then cropped, so the crop rect lives in
 * the rotated image's coordinates and has to follow every flip and turn.
 */

import { clampRectInside, type Point, type Rect, type Size } from '../../geometry/rect.js';
import { type FlipState, toggleFlip } from '../flip/state.js';
import { rotatedOutputSize } from '../rotate/output-size.js';
import { type RotateState, rotateCounterClockwise, setFreeAngle } from '../rotate/state.js';
import { fitRectToBoundsWithRatio } from './aspect-ratio.js';
import { cropBounds } from './bounds.js';
import type { CropState } from './state.js';

export interface CropGeometry {
  readonly flip: FlipState;
  readonly rotate: RotateState;
  readonly crop: CropState;
}

/** Quarter turn to the left; the crop turns with the image. */
export function turnCropLeft(geometry: CropGeometry): CropGeometry {
  const { crop } = geometry;
  const { rect, imageSize } = crop;
  const aspectRatio = crop.aspectRatio === undefined ? undefined : 1 / crop.aspectRatio;
  return {
    ...geometry,
    rotate: rotateCounterClockwise(geometry.rotate),
    crop: {
      ...crop,
      imageSize: { width: imageSize.height, height: imageSize.width },
      rect: {
        x: rect.y,
        y: imageSize.width - rect.x - rect.width,
        width: rect.height,
        height: rect.width,
      },
      aspectRatio,
      activePresetIndex:
        aspectRatio === undefined ? crop.activePresetIndex : presetIndexFor(crop, aspectRatio),
    },
  };
}

/** Mirror what the user sees. A mirror reverses the turn: mirror ∘ rotate(a) = rotate(-a) ∘ mirror. */
export function mirrorCrop(geometry: CropGeometry, axis: 'horizontal' | 'vertical'): CropGeometry {
  const { rotate, crop } = geometry;
  const { rect, imageSize } = crop;
  return {
    flip: toggleFlip(geometry.flip, axis),
    rotate: {
      quarterTurns:
        rotate.quarterTurns === 1 ? 3 : rotate.quarterTurns === 3 ? 1 : rotate.quarterTurns,
      freeAngle: rotate.freeAngle === 0 ? 0 : -rotate.freeAngle,
    },
    crop: {
      ...crop,
      rect:
        axis === 'horizontal'
          ? { ...rect, x: imageSize.width - rect.x - rect.width }
          : { ...rect, y: imageSize.height - rect.y - rect.height },
    },
  };
}

/** Set the straighten angle; the crop keeps its place and share of the frame. */
export function straightenCrop(
  geometry: CropGeometry,
  source: Size,
  angleDeg: number,
): CropGeometry {
  const rotate = setFreeAngle(geometry.rotate, angleDeg);
  const { crop } = geometry;
  const imageSize = rotatedOutputSize(source, rotate);
  const bounds = cropBounds({ imageSize, room: crop.room });
  return {
    ...geometry,
    rotate,
    crop: {
      ...crop,
      imageSize,
      rect: clampRectInside(scaleRect(crop.rect, crop.imageSize, imageSize), bounds),
    },
  };
}

/** Map a rect from one image size to another. A full-size side stays exactly full size. */
export function scaleRect(rect: Rect, from: Size, to: Size): Rect {
  const sx = to.width / from.width;
  const sy = to.height / from.height;
  return {
    x: rect.x * sx,
    y: rect.y * sy,
    width: rect.width === from.width ? to.width : rect.width * sx,
    height: rect.height === from.height ? to.height : rect.height * sy,
  };
}

/** Share of the largest crop that 100% leaves. */
const SMALLEST_SHARE = 0.05;

/** How far in the crop is, 0 (as large as its shape allows) to 100. */
export function cropScale(crop: CropState): number {
  const share = crop.rect.width / largestSameShape(crop).width;
  return Math.min(100, Math.max(0, ((1 - share) / (1 - SMALLEST_SHARE)) * 100));
}

/** Resize the crop around its centre, keeping its shape. */
export function setCropScale(crop: CropState, percent: number): CropState {
  const largest = largestSameShape(crop);
  const share = 1 - (Math.min(100, Math.max(0, percent)) / 100) * (1 - SMALLEST_SHARE);
  const width = Math.max(1, largest.width * share);
  const height = Math.max(1, largest.height * share);
  const { rect } = crop;
  return {
    ...crop,
    rect: clampRectInside(
      {
        x: rect.x + (rect.width - width) / 2,
        y: rect.y + (rect.height - height) / 2,
        width,
        height,
      },
      cropBounds(crop),
    ),
  };
}

/**
 * Make the picture `factor` times as large inside the crop's frame. The point `at` of the
 * picture keeps its place in the frame. Gives back the same crop when it can't go further.
 */
export function zoomCrop(crop: CropState, factor: number, at: Point): CropState {
  if (!Number.isFinite(factor) || factor <= 0 || factor === 1) return crop;
  const { rect } = crop;
  const largest = largestSameShape(crop);
  if (factor < 1 && rect.width > largest.width - 0.5) return crop;
  const smallest = Math.min(rect.width, Math.max(1, largest.width * SMALLEST_SHARE));
  const share = Math.min(largest.width, Math.max(smallest, rect.width / factor)) / rect.width;
  const x = Math.min(rect.x + rect.width, Math.max(rect.x, at.x));
  const y = Math.min(rect.y + rect.height, Math.max(rect.y, at.y));
  const next = {
    x: x - (x - rect.x) * share,
    y: y - (y - rect.y) * share,
    width: rect.width * share,
    height: rect.height * share,
  };
  return { ...crop, rect: clampRectInside(next, cropBounds(crop)) };
}

/** The crop of a picture that was turned to this size, kept from before or else all of it. */
export function reopenCrop(
  crop: CropState,
  imageSize: Size,
  kept?: Rect & { readonly ratio?: number; readonly room?: boolean; readonly round?: boolean },
): CropState {
  const { ratio, room = false, round = false, ...rect } = kept ?? { x: 0, y: 0, ...imageSize };
  return {
    ...crop,
    imageSize,
    room,
    round,
    rect: clampRectInside(rect, cropBounds({ imageSize, room })),
    aspectRatio: ratio,
    activePresetIndex: ratio === undefined ? crop.activePresetIndex : presetIndexFor(crop, ratio),
  };
}

/** The whole picture, for a crop that is free to change shape. */
export function openCrop(crop: CropState): CropState {
  if (crop.aspectRatio !== undefined || crop.room) return crop;
  return { ...crop, rect: cropBounds(crop) };
}

function largestSameShape(crop: CropState): Rect {
  const bounds = cropBounds(crop);
  if (crop.rect.width === bounds.width && crop.rect.height === bounds.height) return bounds;
  return fitRectToBoundsWithRatio(bounds, crop.rect.width / crop.rect.height);
}

function presetIndexFor(crop: CropState, ratio: number): number {
  return crop.presets.findIndex(
    ([preset]) => preset !== undefined && Math.abs(preset - ratio) < 1e-6,
  );
}
