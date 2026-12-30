import type { Size } from '../geometry/rect.js';
import { contextColors, createBakeCanvas, freeCanvas, getBakeContext2D } from './bake-canvas.js';

/** Longest side of the sample. Large enough that a flower in a meadow is in it. */
const SAMPLE_SIDE = 512;
/** More than rounding makes of the same colour, and less than an eye can see. */
const TOLERANCE = 4;

/**
 * The colours a canvas has to hold to keep all of this picture's. Undefined for the usual ones,
 * which every canvas has. Phones take photos with stronger colours than those.
 */
export function colorSpaceOf(
  picture: CanvasImageSource,
  { width, height }: Size,
): PredefinedColorSpace | undefined {
  const scale = Math.min(1, SAMPLE_SIDE / Math.max(width, height));
  const w = Math.max(1, Math.round(width * scale));
  const h = Math.max(1, Math.round(height * scale));

  try {
    // The only step with the whole picture in it. A canvas for reading would copy all of it first.
    const wide = createBakeCanvas(w, h, { colorSpace: 'display-p3' });
    const ctx = getBakeContext2D(wide);
    // Not every browser has them, and the others take no notice.
    if (contextColors(ctx).colorSpace !== 'display-p3') return undefined;
    // Mixed with its surroundings, a small strong colour would be lost.
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(picture, 0, 0, w, h);
    const before = ctx.getImageData(0, 0, w, h);

    const usual = createBakeCanvas(w, h);
    const usualCtx = getBakeContext2D(usual, { willReadFrequently: true });
    usualCtx.putImageData(before, 0, 0);
    const after = usualCtx.getImageData(0, 0, w, h, { colorSpace: 'display-p3' });
    freeCanvas(wide.canvas);
    freeCanvas(usual.canvas);
    return isSame(before.data, after.data) ? undefined : 'display-p3';
  } catch {
    // Then it is saved in the usual colours, like everywhere before.
    return undefined;
  }
}

function isSame(before: Uint8ClampedArray, after: Uint8ClampedArray): boolean {
  for (let i = 0; i < before.length; i++) {
    // The colour of a see-through pixel is too rough to compare.
    if (before[i | 3] !== 255) continue;
    if (Math.abs((before[i] ?? 0) - (after[i] ?? 0)) > TOLERANCE) return false;
  }
  return true;
}
