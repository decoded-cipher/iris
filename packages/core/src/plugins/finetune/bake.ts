import {
  colorsOf,
  createBakeCanvas,
  freeCanvas,
  getBakeContext2D,
} from '../../canvas/bake-canvas.js';
import { doPixelJob, type ToneJob } from '../../workers/pixel-jobs.js';
import { startPixelThread } from '../../workers/pixel-thread.js';
import type { SourceImage } from '../utility.js';
import { type Band, bandsOf } from './bands.js';
import { clarityRadius } from './math.js';
import { type FinetuneState, isFinetuneNoOp } from './state.js';

/** More of them would only wait for the pixels, and each holds a few copies of its band. */
const MAX_THREADS = 3;

/**
 * Apply the finetune adjustments at full resolution. Shares the math with the live preview.
 * Works in bands, so a very big photo neither freezes the page nor needs a second full copy.
 */
export async function bakeFinetune(
  state: FinetuneState,
  source: SourceImage,
): Promise<SourceImage> {
  if (isFinetuneNoOp(state)) return source;

  const { width, height } = source;
  const bands = bandsOf(width, height, state.clarity === 0 ? 0 : clarityRadius(width, height));
  const bake = createBakeCanvas(width, height, source);
  const out = getBakeContext2D(bake);
  const scratch = createBakeCanvas(width, Math.max(...bands.map((band) => band.rows)), source);
  const ctx = getBakeContext2D(scratch, { willReadFrequently: true });
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  function read({ top, rows }: Band): ToneJob {
    ctx.clearRect(0, 0, width, scratch.canvas.height);
    ctx.drawImage(source.bitmap, 0, -top, width, height);
    const pixels = ctx.getImageData(0, 0, width, rows).data;
    return { kind: 'tone', state, pixels, width, rows, of: { top, height } };
  }

  const cores = navigator.hardwareConcurrency || 2;
  const count = Math.max(1, Math.min(MAX_THREADS, cores - 1, bands.length));
  const threads = Array.from({ length: count }, startPixelThread);
  // One iterator for all, so each thread takes the next band as soon as it is free.
  const waiting = bands.values();
  try {
    await Promise.all(
      threads.map(async (thread) => {
        for (const band of waiting) {
          let pixels = await thread.run(() => read(band));
          if (!pixels) {
            await breathe();
            pixels = doPixelJob(read(band));
          }
          const { top, rows, from, count } = band;
          const image = new ImageData(pixels, width, rows, colorsOf(source));
          out.putImageData(image, 0, top, 0, from, width, count);
        }
      }),
    );
  } finally {
    for (const thread of threads) thread.stop();
    freeCanvas(scratch.canvas);
  }

  return { ...source, bitmap: bake.canvas };
}

/** Let the page paint and answer touches. Unlike a timer, not slowed down in a hidden tab. */
function breathe(): Promise<void> {
  return new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => {
      port1.close();
      resolve();
    };
    port2.postMessage(null);
  });
}
