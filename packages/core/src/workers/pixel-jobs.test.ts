import { describe, expect, it } from 'vitest';
import { DEFAULT_FINETUNE_STATE, setFinetune } from '../plugins/finetune/state.js';
import { doPixelJob, type ToneJob } from './pixel-jobs.js';

const WIDTH = 40;
const HEIGHT = 60;

function noise(): Uint8ClampedArray<ArrayBuffer> {
  const pixels = new Uint8ClampedArray(WIDTH * HEIGHT * 4);
  for (let i = 0; i < pixels.length; i++) pixels[i] = i % 4 === 3 ? 255 : (i * 7919) % 256;
  return pixels;
}

const job = (state: ToneJob['state']): ToneJob => ({
  kind: 'tone',
  state,
  pixels: noise(),
  width: WIDTH,
  rows: HEIGHT,
  of: { top: 0, height: HEIGHT },
});

describe('doPixelJob', () => {
  it('adjusts colours in the pixels it was given', () => {
    const bright = job(setFinetune(DEFAULT_FINETUNE_STATE, 'brightness', 40));
    const result = doPixelJob(bright);
    expect(result).toBe(bright.pixels);
    expect(result).not.toEqual(noise());
  });

  it('needs a second copy for clarity, which looks at the original around each pixel', () => {
    const clear = job(setFinetune(DEFAULT_FINETUNE_STATE, 'clarity', 60));
    const result = doPixelJob(clear);
    expect(result).not.toEqual(noise());
    expect(clear.pixels).toEqual(noise());
  });

  it('takes a picture apart for a WebP, with its alpha only when it has any', () => {
    const picture = { kind: 'planes', width: WIDTH, height: HEIGHT } as const;
    const solid = doPixelJob({ ...picture, pixels: noise() });
    expect(solid.i420).toHaveLength((WIDTH * HEIGHT * 3) / 2);
    expect(solid.alpha).toBeNull();
    const pixels = noise();
    pixels[3] = 0;
    expect(doPixelJob({ ...picture, pixels }).alpha?.length).toBeGreaterThan(0);
  });
});
