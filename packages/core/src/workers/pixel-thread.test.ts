import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PixelJob, PixelResults } from './pixel-jobs.js';

const job = (): PixelJob => ({
  kind: 'planes',
  pixels: new Uint8ClampedArray(4),
  width: 1,
  height: 1,
});

/** Stands in for the browser's worker, and answers or fails when told to. */
class FakeWorker {
  static made: FakeWorker[] = [];
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onerror: ((event?: Event) => void) | null = null;
  readonly postMessage = vi.fn();
  readonly terminate = vi.fn();
  constructor() {
    FakeWorker.made.push(this);
  }
}

const construct = vi.fn(() => new FakeWorker());
vi.mock('./pixel-worker.js?worker&inline', () => ({
  default: class {
    constructor() {
      // biome-ignore lint/correctness/noConstructorReturn: hands out the stand-in.
      return construct();
    }
  },
}));

describe('startPixelThread', () => {
  // A fresh copy each time, as it remembers that workers are forbidden.
  const start = async () => (await import('./pixel-thread.js')).startPixelThread();

  beforeEach(() => {
    vi.resetModules();
    vi.stubGlobal('Worker', FakeWorker);
    FakeWorker.made = [];
    construct.mockClear();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('hands the pixels over and gives back the answer', async () => {
    const thread = await start();
    const sent = job();
    const result = thread.run(() => sent);
    const [worker] = FakeWorker.made;
    expect(worker?.postMessage).toHaveBeenCalledWith(sent, { transfer: [sent.pixels.buffer] });
    const answer = { i420: new Uint8Array(1), alpha: null } satisfies PixelResults['planes'];
    worker?.onmessage?.({ data: answer });
    expect(await result).toBe(answer);
    thread.stop();
    expect(worker?.terminate).toHaveBeenCalled();
  });

  it('leaves the work to the caller where there are no workers', async () => {
    vi.stubGlobal('Worker', undefined);
    const makeJob = vi.fn(job);
    expect(await (await start()).run(makeJob)).toBeUndefined();
    expect(makeJob).not.toHaveBeenCalled();
    expect(construct).not.toHaveBeenCalled();
  });

  it.each([
    [
      'refuses to start',
      () => {
        construct.mockImplementationOnce(() => {
          throw new DOMException('Not allowed', 'SecurityError');
        });
      },
    ],
    [
      'fails later',
      () => {
        construct.mockImplementationOnce(() => {
          const worker = new FakeWorker();
          worker.postMessage.mockImplementation(() => worker.onerror?.());
          return worker;
        });
      },
    ],
  ])('does not try again once one %s', async (_, prepare) => {
    prepare();
    const thread = await start();
    expect(await thread.run(job)).toBeUndefined();
    expect(await thread.run(job)).toBeUndefined();
    expect(await (await start()).run(job)).toBeUndefined();
    expect(construct).toHaveBeenCalledTimes(1);
  });
});
