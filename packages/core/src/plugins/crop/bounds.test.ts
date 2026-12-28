import { describe, expect, it } from 'vitest';
import { cropPixels } from './bake.js';
import {
  cropBounds,
  MAX_PICTURE_PIXELS,
  MAX_PICTURE_SIDE,
  reachesOutside,
  setCropRoom,
  setCropRound,
} from './bounds.js';
import { cropScale, mirrorCrop, setCropScale, straightenCrop, turnCropLeft } from './geometry.js';
import { applyPresetByIndex, type CropState, initialCropState } from './state.js';

const imageSize = { width: 1200, height: 800 };
const start = initialCropState({
  imageSize,
  presets: [
    [undefined, 'Custom'],
    [1, 'Square'],
    [16 / 9, '16:9'],
  ],
  filter: undefined,
});
const roomy = setCropRoom(start, true);
const geometryOf = (crop: CropState) => ({
  flip: { horizontal: false, vertical: false },
  rotate: { quarterTurns: 0 as const, freeAngle: 0 },
  crop,
});

describe('cropBounds', () => {
  it('is the picture until there is room around it', () => {
    expect(cropBounds(start)).toEqual({ x: 0, y: 0, width: 1200, height: 800 });
    expect(cropBounds(roomy)).toEqual({ x: -1200, y: -1200, width: 3600, height: 3200 });
  });

  it.each([
    [4000, 3000],
    [16_384, 2000],
    [10_000, 12_000],
    [100, 16_000],
  ])('never allows more than a browser can save (%i × %i)', (width, height) => {
    const bounds = cropBounds({ imageSize: { width, height }, room: true });
    expect(Math.max(bounds.width, bounds.height)).toBeLessThanOrEqual(MAX_PICTURE_SIDE);
    expect(bounds.width * bounds.height).toBeLessThanOrEqual(MAX_PICTURE_PIXELS);
    expect(bounds.width).toBeGreaterThanOrEqual(width);
    expect(bounds.height).toBeGreaterThanOrEqual(height);
  });
});

describe('setCropRoom', () => {
  it('puts the chosen shape around the whole picture, and back inside it', () => {
    const square = applyPresetByIndex(start, 1);
    const around = setCropRoom(square, true);
    expect(around.rect).toEqual({ x: 0, y: -200, width: 1200, height: 1200 });
    expect(setCropRoom(around, false)).toEqual(square);
  });

  it('fits a wide shape around a tall phone picture', () => {
    const phone = initialCropState({
      imageSize: { width: 3000, height: 4000 },
      presets: start.presets,
      filter: undefined,
    });
    const { rect } = applyPresetByIndex(setCropRoom(phone, true), 2);
    expect(rect.height).toBe(4000);
    expect(rect.width).toBeCloseTo(4000 * (16 / 9));
  });

  it('keeps the part on the picture of a free crop', () => {
    const crop = { ...roomy, rect: { x: -100, y: 100, width: 500, height: 900 } };
    expect(setCropRoom(crop, false).rect).toEqual({ x: 0, y: 100, width: 400, height: 700 });
  });

  it('goes back to the whole picture when the crop was beside it', () => {
    const crop = { ...roomy, rect: { x: -500, y: 0, width: 300, height: 300 } };
    expect(setCropRoom(crop, false).rect).toEqual(start.rect);
  });
});

describe('setCropRound', () => {
  it('makes a free crop a square, and leaves it one', () => {
    const round = setCropRound(start, true);
    expect(round).toMatchObject({ round: true, aspectRatio: 1, activePresetIndex: 1 });
    expect(round.rect).toEqual({ x: 200, y: 0, width: 800, height: 800 });
    expect(setCropRound(round, false)).toEqual({ ...round, round: false });
  });

  it('keeps a shape that was already chosen', () => {
    const wide = applyPresetByIndex(start, 2);
    expect(setCropRound(wide, true)).toEqual({ ...wide, round: true });
  });
});

describe('a crop that reaches outside', () => {
  const crop = applyPresetByIndex(roomy, 1);

  it('stays where it is through four turns and two flips', () => {
    let g = geometryOf(crop);
    for (let i = 0; i < 4; i++) g = { ...g, ...turnCropLeft(g) } as typeof g;
    expect(g.crop.rect).toEqual(crop.rect);
    const flipped = mirrorCrop(mirrorCrop(geometryOf(crop), 'vertical'), 'vertical');
    expect(flipped.crop.rect).toEqual(crop.rect);
  });

  it('still reaches outside after straightening', () => {
    const { crop: tilted } = straightenCrop(geometryOf(crop), imageSize, 10);
    expect(reachesOutside(tilted.rect, tilted.imageSize)).toBe(true);
  });

  it('does not jump when the Scale dial is set to what it shows', () => {
    const { rect } = setCropScale(crop, cropScale(crop));
    expect(rect.x).toBeCloseTo(crop.rect.x);
    expect(rect.y).toBeCloseTo(crop.rect.y);
    expect(rect.width).toBeCloseTo(crop.rect.width);
  });

  it('is saved with its edges on whole pixels, without an extra line', () => {
    expect(cropPixels({ x: -100.4, y: 0, width: 1300.4, height: 800 }, imageSize)).toEqual({
      x: -100,
      y: 0,
      width: 1300,
      height: 800,
    });
  });

  it('ignores rounding errors at the edge of the picture', () => {
    const rect = { x: -1e-9, y: 0, width: 1200 + 1e-9, height: 800 };
    expect(reachesOutside(rect, imageSize)).toBe(false);
    expect(cropPixels(rect, imageSize)).toEqual({ x: 0, y: 0, width: 1200, height: 800 });
  });
});
