import { createBakeCanvas, getBakeContext2D } from '../canvas/bake-canvas.js';
import { roundOff } from '../canvas/round-off.js';
import type { SourceImage } from '../plugins/utility.js';
import { type Placement, placementMatrix } from './placement.js';

/**
 * Flip, turn and crop in one step. Baked one by one, a tilted picture has already
 * lost its corners when a crop that reaches outside asks for them.
 */
export function bakePlacement(
  source: SourceImage,
  placement: Placement,
  round = false,
): SourceImage {
  const { width, height } = placement.size;
  const bake = createBakeCanvas(width, height);
  const ctx = getBakeContext2D(bake);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  const { a, b, c, d, e, f } = placementMatrix(placement);
  ctx.setTransform(a, b, c, d, e, f);
  ctx.drawImage(source.bitmap, 0, 0, source.width, source.height);
  if (round) roundOff(ctx, placement.size);
  return { bitmap: bake.canvas, width, height, mimeType: source.mimeType };
}
