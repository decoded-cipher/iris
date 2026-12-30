/** The slow work on pixels. It can run in a background thread, so nothing here may use the page. */

import { encodeAlphaLossless } from '../pipeline/webp/alpha-lossless.js';
import { alphaPlane, rgbaToI420 } from '../pipeline/webp/yuv.js';
import {
  applyFinetuneToImageData,
  boxBlur,
  clarityRadius,
  type RowsOf,
} from '../plugins/finetune/math.js';
import type { FinetuneState } from '../plugins/finetune/state.js';

type Pixels = Uint8ClampedArray<ArrayBuffer>;

/** Adjust the colours of some rows of a picture. */
export interface ToneJob {
  readonly kind: 'tone';
  readonly state: FinetuneState;
  readonly pixels: Pixels;
  readonly width: number;
  readonly rows: number;
  readonly of: RowsOf;
}

/** Turn a picture into what a WebP is made of. */
export interface PlanesJob {
  readonly kind: 'planes';
  readonly pixels: Pixels;
  readonly width: number;
  readonly height: number;
}

export interface PixelResults {
  readonly tone: Pixels;
  readonly planes: {
    readonly i420: Uint8Array<ArrayBuffer>;
    /** Compressed, or null when nothing is see-through. */
    readonly alpha: Uint8Array<ArrayBuffer> | null;
  };
}

export type PixelJob = ToneJob | PlanesJob;

export function doPixelJob<J extends PixelJob>(job: J): PixelResults[J['kind']];
export function doPixelJob(job: PixelJob): PixelResults[PixelJob['kind']] {
  return job.kind === 'tone' ? tone(job) : planes(job);
}

/** For a background thread: do one job at a time, and answer each. */
export function answerJobs(): void {
  self.onmessage = ({ data }: MessageEvent<PixelJob>) => {
    const result = doPixelJob(data);
    const parts = result instanceof Uint8ClampedArray ? [result] : [result.i420, result.alpha];
    self.postMessage(result, { transfer: parts.flatMap((part) => part?.buffer ?? []) });
  };
}

function tone({ state, pixels, width, rows, of }: ToneJob): Pixels {
  const image = { data: pixels, width, height: rows };
  if (state.clarity === 0) {
    applyFinetuneToImageData(state, image, image, undefined, of);
    return pixels;
  }
  // Clarity compares the result with the blurred original, so it can't work in place.
  const toned = { data: new Uint8ClampedArray(pixels.length), width, height: rows };
  const blurred = boxBlur(pixels, width, rows, clarityRadius(width, of.height));
  applyFinetuneToImageData(state, image, toned, blurred, of);
  return toned.data;
}

function planes({ pixels, width, height }: PlanesJob): PixelResults['planes'] {
  const alpha = alphaPlane(pixels);
  return {
    i420: rgbaToI420(pixels, width, height),
    alpha: alpha && encodeAlphaLossless(alpha),
  };
}
