// For the packages that check this file along with their own.
/// <reference path="./vite-worker.d.ts" />

import type { PixelJob, PixelResults } from './pixel-jobs.js';
import PixelWorker from './pixel-worker.js?worker&inline';

/** A page's security rules can forbid workers. Trying again would only log the same error again. */
let isForbidden = false;

/** A background thread for one job at a time. */
export interface PixelThread {
  /**
   * Do the job in the background. Undefined when that isn't possible here, and then the caller
   * has to do it. The job is only made for a working thread, as its pixels move there.
   */
  run<J extends PixelJob>(makeJob: () => J): Promise<PixelResults[J['kind']] | undefined>;
  stop(): void;
}

export function startPixelThread(): PixelThread {
  let worker = startWorker();
  return {
    run(makeJob) {
      return new Promise((resolve) => {
        if (!worker) {
          resolve(undefined);
          return;
        }
        const fail = (event?: Event): void => {
          event?.preventDefault();
          isForbidden = true;
          worker?.terminate();
          worker = undefined;
          resolve(undefined);
        };
        worker.onmessage = ({ data }) => resolve(data);
        worker.onerror = fail;
        worker.onmessageerror = fail;
        const job = makeJob();
        worker.postMessage(job, { transfer: [job.pixels.buffer] });
      });
    },
    stop: () => worker?.terminate(),
  };
}

function startWorker(): Worker | undefined {
  if (isForbidden || typeof Worker === 'undefined') return undefined;
  try {
    return new PixelWorker();
  } catch {
    isForbidden = true;
    return undefined;
  }
}
