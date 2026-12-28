import { describe, expect, it } from 'vitest';
import { coverCrop } from './thumbnails.js';

describe('coverCrop', () => {
  const dims = { width: 60, height: 72 };

  it('takes the middle of a wide picture, at its full height', () => {
    expect(coverCrop({ width: 1200, height: 720 }, dims)).toEqual({
      x: 300,
      y: 0,
      width: 600,
      height: 720,
    });
  });

  it('takes the middle of a tall picture, at its full width', () => {
    expect(coverCrop({ width: 600, height: 2000 }, dims)).toEqual({
      x: 0,
      y: 640,
      width: 600,
      height: 720,
    });
  });
});
