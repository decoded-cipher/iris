import { createBakeCanvas, getBakeContext2D } from '../../canvas/bake-canvas.js';
import { roundOff } from '../../canvas/round-off.js';
import { type Rect, roundRect, type Size } from '../../geometry/rect.js';
import type { SourceImage } from '../utility.js';
import { reachesOutside } from './bounds.js';

export interface CropBakeInput {
  /** The cropped region, in image-space pixels. */
  readonly rect: Rect;
  readonly round?: boolean;
}

/** The whole pixels a crop keeps of an image of size `bounds`. */
export function cropPixels(rect: Rect, bounds: Size): Rect {
  if (reachesOutside(rect, bounds)) {
    // Edges, not sizes: rounded apart, position and size can leave an empty line.
    const left = Math.round(rect.x);
    const top = Math.round(rect.y);
    return {
      x: left,
      y: top,
      width: Math.max(1, Math.round(rect.x + rect.width) - left),
      height: Math.max(1, Math.round(rect.y + rect.height) - top),
    };
  }
  const rounded = roundRect(rect);
  const x = clamp(rounded.x, 0, bounds.width);
  const y = clamp(rounded.y, 0, bounds.height);
  return {
    x,
    y,
    width: clamp(rounded.width, 1, bounds.width - x),
    height: clamp(rounded.height, 1, bounds.height - y),
  };
}

export function bakeCrop(source: SourceImage, input: CropBakeInput): SourceImage {
  const { x, y, width, height } = cropPixels(input.rect, source);
  const bake = createBakeCanvas(width, height);
  const ctx = getBakeContext2D(bake);
  ctx.drawImage(source.bitmap, x, y, width, height, 0, 0, width, height);
  if (input.round) roundOff(ctx, { width, height });
  return { bitmap: bake.canvas, width, height, mimeType: source.mimeType };
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}
