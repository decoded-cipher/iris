import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as bakeCanvas from '../../canvas/bake-canvas.js';
import type { SourceImage } from '../utility.js';
import { shrinkToFit } from './bake.js';

const picture = { bitmap: {}, width: 4000, height: 3000, mimeType: 'image/png' } as SourceImage;

beforeEach(() => {
  vi.spyOn(bakeCanvas, 'createBakeCanvas').mockReturnValue({
    kind: 'offscreen',
    canvas: { getContext: () => ({ drawImage: () => undefined }) },
  } as unknown as bakeCanvas.BakeCanvas);
});
afterEach(() => vi.restoreAllMocks());

describe('shrinkToFit', () => {
  it.each([
    [1000, undefined, 1000, 750],
    [undefined, 300, 400, 300],
    [1000, 300, 400, 300],
    [3999.5, undefined, 4000, 3000],
    [1, undefined, 1, 1],
  ])('fits %s × %s', (maxWidth, maxHeight, width, height) => {
    expect(shrinkToFit(picture, maxWidth, maxHeight)).toMatchObject({ width, height });
  });

  it.each([
    [4000, 3000],
    [9000, undefined],
    [0, -5],
    [Number.NaN, undefined],
  ])('leaves the picture as it is for %s × %s', (maxWidth, maxHeight) => {
    expect(shrinkToFit(picture, maxWidth, maxHeight)).toBe(picture);
  });
});
