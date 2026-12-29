/**
 * Pure math for the finetune adjustments. Slider values arrive in
 * [-100, +100] from `state.ts`. Shared by the bake (full-resolution)
 * and the live preview (display-resolution).
 */

import type { FinetuneState } from './state.js';

/**
 * 256-entry LUT collapsing brightness + contrast + exposure + gamma into
 * one per-byte mapping. The other adjustments run after it.
 */
export function buildFinetuneLut(state: FinetuneState): Uint8ClampedArray {
  const lut = new Uint8ClampedArray(256);

  // brightness: -100 → -0.5, +100 → +0.5 on the normalised value
  const brightnessOffset = state.brightness / 200;
  // contrast multiplier around mid-gray: -100 → 0×, +100 → 2×
  const contrastFactor = 1 + state.contrast / 100;
  // exposure multiplier: -100 → 0.5×, +100 → 1.5×
  const exposureFactor = 1 + state.exposure / 200;
  // gamma exponent: -100 → 2.0, 0 → 1.0, +100 → 0.5
  const gammaExponent = gammaExponentFor(state.gamma);

  for (let v = 0; v < 256; v++) {
    let x = v / 255;
    x = x * exposureFactor;
    x = (x - 0.5) * contrastFactor + 0.5;
    x = x + brightnessOffset;
    if (x < 0) x = 0;
    else if (x > 1) x = 1;
    x = x ** gammaExponent;
    if (x < 0) x = 0;
    else if (x > 1) x = 1;
    lut[v] = Math.round(x * 255);
  }

  return lut;
}

function gammaExponentFor(slider: number): number {
  if (slider === 0) return 1;
  if (slider > 0) return 1 - 0.5 * (slider / 100);
  return 1 + 1.0 * (-slider / 100);
}

/**
 * Apply the LUT, saturation and temperature in one pass. `src`/`dst` may be the
 * same buffer. Saturation: -100 → grayscale (Rec. 709), 0 → identity, +100 → 2×.
 * Temperature comes last, so a grey picture can still be tinted.
 */
export function applyFinetuneColor(
  src: Uint8ClampedArray,
  dst: Uint8ClampedArray,
  lut: Uint8ClampedArray,
  state: FinetuneState,
): void {
  const len = src.length;
  if (dst.length !== len) {
    throw new Error('applyFinetuneColor: src/dst length mismatch');
  }

  const saturation = 1 + state.saturation / 100;
  const warmth = state.temperature / 100;
  const red = 1 + 0.25 * warmth;
  const green = 1 + 0.04 * warmth;
  const blue = 1 - 0.35 * warmth;

  // Fast path for the common identity.
  if (saturation === 1 && warmth === 0) {
    for (let i = 0; i < len; i += 4) {
      dst[i] = lut[src[i]];
      dst[i + 1] = lut[src[i + 1]];
      dst[i + 2] = lut[src[i + 2]];
      dst[i + 3] = src[i + 3];
    }
    return;
  }

  for (let i = 0; i < len; i += 4) {
    const r0 = lut[src[i]];
    const g0 = lut[src[i + 1]];
    const b0 = lut[src[i + 2]];
    // Rec. 709 luminance.
    const y = 0.2126 * r0 + 0.7152 * g0 + 0.0722 * b0;
    let r = (y + (r0 - y) * saturation) * red;
    let g = (y + (g0 - y) * saturation) * green;
    let b = (y + (b0 - y) * saturation) * blue;
    if (r < 0) r = 0;
    else if (r > 255) r = 255;
    if (g < 0) g = 0;
    else if (g > 255) g = 255;
    if (b < 0) b = 0;
    else if (b > 255) b = 255;
    dst[i] = r;
    dst[i + 1] = g;
    dst[i + 2] = b;
    dst[i + 3] = src[i + 3];
  }
}

/**
 * Sharpen or soften: adds `clarity`% of the fine detail in `src` (its brightness
 * minus the blurred brightness) to `dst`. Both go through `lut` first, so softening
 * never takes away more detail than the tones have left. Flat areas and colours stay.
 */
export function applyClarity(
  dst: Uint8ClampedArray,
  src: Uint8ClampedArray,
  blurred: Uint8ClampedArray,
  clarity: number,
  lut: Uint8ClampedArray,
): void {
  if (clarity === 0) return;
  const amount = clarity / 100;
  for (let i = 0; i < dst.length; i += 4) {
    const detail =
      amount *
      (0.2126 * (lut[src[i]] - lut[blurred[i]]) +
        0.7152 * (lut[src[i + 1]] - lut[blurred[i + 1]]) +
        0.0722 * (lut[src[i + 2]] - lut[blurred[i + 2]]));
    dst[i] = dst[i] + detail;
    dst[i + 1] = dst[i + 1] + detail;
    dst[i + 2] = dst[i + 2] + detail;
  }
}

/** Which rows of the whole picture an image holds, when it is only a part. */
export interface RowsOf {
  readonly top: number;
  readonly height: number;
}

/** Darken (or, below 0, lighten) towards the corners of the whole picture. */
export function applyVignette(image: RasterImage, vignette: number, rows?: RowsOf): void {
  if (vignette === 0) return;
  const { data, width, height } = image;
  const top = rows?.top ?? 0;
  const whole = rows?.height ?? height;
  const amount = Math.abs(vignette / 100) * 0.9;
  const target = vignette > 0 ? 0 : 255;
  for (let y = 0; y < height; y++) {
    const dy = ((top + y + 0.5) / whole) * 2 - 1;
    for (let x = 0; x < width; x++) {
      const dx = ((x + 0.5) / width) * 2 - 1;
      // 0 in the middle, 1 in the corners.
      const reach = Math.max(0, ((dx * dx + dy * dy) / 2 - 0.12) / 0.88);
      if (reach === 0) continue;
      const mix = amount * reach * (2 - reach);
      const i = (y * width + x) * 4;
      data[i] += (target - data[i]) * mix;
      data[i + 1] += (target - data[i + 1]) * mix;
      data[i + 2] += (target - data[i + 2]) * mix;
    }
  }
}

/** Blur radius for clarity. It follows the image size, so a small preview matches the saved picture. */
export function clarityRadius(width: number, height: number): number {
  return Math.max(1, Math.round(Math.max(width, height) / 1200));
}

/** Box blur of the colour channels, clamped at the edges. Cost doesn't depend on `radius`. */
export function boxBlur(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  radius: number,
): Uint8ClampedArray {
  return blurDown(blurAcross(src, width, height, radius), width, height, radius);
}

function blurAcross(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  radius: number,
): Uint8ClampedArray {
  const dst = new Uint8ClampedArray(src.length);
  const share = 1 / (radius * 2 + 1);
  for (let y = 0; y < height; y++) {
    const start = y * width * 4;
    const end = start + (width - 1) * 4;
    let r = 0;
    let g = 0;
    let b = 0;
    for (let k = -radius; k <= radius; k++) {
      const i = Math.min(end, Math.max(start, start + k * 4));
      r += src[i];
      g += src[i + 1];
      b += src[i + 2];
    }
    for (let i = start; i <= end; i += 4) {
      dst[i] = r * share;
      dst[i + 1] = g * share;
      dst[i + 2] = b * share;
      const enters = Math.min(end, i + (radius + 1) * 4);
      const leaves = Math.max(start, i - radius * 4);
      r += src[enters] - src[leaves];
      g += src[enters + 1] - src[leaves + 1];
      b += src[enters + 2] - src[leaves + 2];
    }
  }
  return dst;
}

/** Goes row by row with a sum for every column: down one column at a time is several times slower. */
function blurDown(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  radius: number,
): Uint8ClampedArray {
  const dst = new Uint8ClampedArray(src.length);
  const share = 1 / (radius * 2 + 1);
  const row = width * 4;
  const last = (height - 1) * row;
  const sums = new Int32Array(row);
  for (let k = -radius; k <= radius; k++) {
    const from = Math.min(last, Math.max(0, k * row));
    for (let i = 0; i < row; i++) sums[i] += src[from + i];
  }
  for (let start = 0; start <= last; start += row) {
    const enters = Math.min(last, start + (radius + 1) * row);
    const leaves = Math.max(0, start - radius * row);
    for (let i = 0; i < row; i += 4) {
      dst[start + i] = sums[i] * share;
      dst[start + i + 1] = sums[i + 1] * share;
      dst[start + i + 2] = sums[i + 2] * share;
      sums[i] += src[enters + i] - src[leaves + i];
      sums[i + 1] += src[enters + i + 1] - src[leaves + i + 1];
      sums[i + 2] += src[enters + i + 2] - src[leaves + i + 2];
    }
  }
  return dst;
}

/** Structural raster shape so tests can pass a plain object (some jsdom versions lack `ImageData`). */
export interface RasterImage {
  // ArrayBuffer-pinned so data is assignable to `new ImageData(...)`.
  readonly data: Uint8ClampedArray<ArrayBuffer>;
  readonly width: number;
  readonly height: number;
}

/**
 * Apply every adjustment. `baseline` and `dst` may share a buffer unless clarity is
 * on. Pass `blurred` to reuse a blur of the same baseline, and `rows` when the
 * images hold only a part of the picture.
 */
export function applyFinetuneToImageData(
  state: FinetuneState,
  baseline: RasterImage,
  dst: RasterImage,
  blurred?: Uint8ClampedArray,
  rows?: RowsOf,
): void {
  if (
    baseline.width !== dst.width ||
    baseline.height !== dst.height ||
    baseline.data.length !== dst.data.length
  ) {
    throw new Error('applyFinetuneToImageData: baseline/dst dimensions mismatch');
  }
  const lut = buildFinetuneLut(state);
  applyFinetuneColor(baseline.data, dst.data, lut, state);
  if (state.clarity !== 0) {
    const { data, width, height } = baseline;
    const reference = blurred ?? boxBlur(data, width, height, clarityRadius(width, height));
    applyClarity(dst.data, data, reference, state.clarity, lut);
  }
  applyVignette(dst, state.vignette, rows);
}
