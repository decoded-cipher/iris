/** What runs in the background thread: one job at a time, and an answer to each. */

import { doPixelJob, type PixelJob } from './pixel-jobs.js';

self.onmessage = ({ data }: MessageEvent<PixelJob>) => {
  const result = doPixelJob(data);
  const parts = result instanceof Uint8ClampedArray ? [result] : [result.i420, result.alpha];
  self.postMessage(result, { transfer: parts.flatMap((part) => part?.buffer ?? []) });
};
