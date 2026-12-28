/** How far a crop may reach: the picture, or with `room` also the space around it. */

import { clampRectInside, type Rect, type Size } from '../../geometry/rect.js';
import { fitRectToBoundsWithRatio } from './aspect-ratio.js';
import type { CropState } from './state.js';

/** Past these, browsers hand out blank canvases instead of an error. */
export const MAX_PICTURE_SIDE = 16_384;
export const MAX_PICTURE_PIXELS = 120_000_000;

/** Enough for any shape around a phone photo, and still light enough to save on a phone. */
const ROOM_PIXELS = 64_000_000;

export function cropBounds({ imageSize, room }: Pick<CropState, 'imageSize' | 'room'>): Rect {
  const { width, height } = imageSize;
  const picture: Rect = { x: 0, y: 0, width, height };
  if (!room) return picture;
  const longest = Math.max(width, height);
  const pixels = Math.min(MAX_PICTURE_PIXELS, Math.max(ROOM_PIXELS, 2 * width * height));
  // The extra side `t` at which (width + t)(height + t) reaches the limit.
  const sum = width + height;
  const extra = (Math.sqrt(sum ** 2 - 4 * (width * height - pixels)) - sum) / 2;
  const margin = Math.max(
    0,
    Math.floor(Math.min(longest, (MAX_PICTURE_SIDE - longest) / 2, extra / 2)),
  );
  return grow(picture, margin, margin);
}

/** Whether a crop takes in space outside the picture; rounding errors don't count. */
export function reachesOutside(rect: Rect, { width, height }: Size): boolean {
  return (
    rect.x < -0.5 ||
    rect.y < -0.5 ||
    rect.x + rect.width > width + 0.5 ||
    rect.y + rect.height > height + 0.5
  );
}

/** The crop a shape starts with: the largest inside the picture, or with room the one around it. */
export function cropOfRatio(crop: CropState, ratio: number): Rect {
  const { width, height } = crop.imageSize;
  const picture: Rect = { x: 0, y: 0, width, height };
  if (!crop.room) return fitRectToBoundsWithRatio(picture, ratio);
  const around = {
    width: Math.max(width, height * ratio),
    height: Math.max(height, width / ratio),
  };
  const bounds = cropBounds(crop);
  if (around.width > bounds.width || around.height > bounds.height) {
    return fitRectToBoundsWithRatio(bounds, ratio);
  }
  return grow(picture, (around.width - width) / 2, (around.height - height) / 2);
}

/** Let the crop reach outside the picture, or bring it back inside. */
export function setCropRoom(crop: CropState, room: boolean): CropState {
  if (room === crop.room) return crop;
  const next = { ...crop, room };
  if (room) {
    return crop.aspectRatio === undefined
      ? next
      : { ...next, rect: cropOfRatio(next, crop.aspectRatio) };
  }
  if (!reachesOutside(crop.rect, crop.imageSize)) return next;
  if (crop.aspectRatio !== undefined) {
    return { ...next, rect: cropOfRatio(next, crop.aspectRatio) };
  }
  return { ...next, rect: overlap(crop.rect, cropBounds(next)) };
}

/** Keep a circle of the picture, or all of it again. A free crop becomes a square first. */
export function setCropRound(crop: CropState, round: boolean): CropState {
  if (!round || crop.aspectRatio !== undefined) return { ...crop, round };
  return {
    ...crop,
    round,
    rect: cropOfRatio(crop, 1),
    aspectRatio: 1,
    activePresetIndex: crop.presets.findIndex(([ratio]) => ratio === 1),
  };
}

/** What two rects share, or all of `b` when they don't meet. */
function overlap(a: Rect, b: Rect): Rect {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  const width = Math.min(a.x + a.width, b.x + b.width) - x;
  const height = Math.min(a.y + a.height, b.y + b.height) - y;
  return width < 1 || height < 1 ? b : clampRectInside({ x, y, width, height }, b);
}

function grow({ x, y, width, height }: Rect, dx: number, dy: number): Rect {
  return { x: x - dx, y: y - dy, width: width + 2 * dx, height: height + 2 * dy };
}
