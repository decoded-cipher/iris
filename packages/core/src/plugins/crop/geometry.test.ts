import { describe, expect, it } from 'vitest';
import type { CropGeometry } from './geometry.js';
import {
  cropScale,
  mirrorCrop,
  openCrop,
  setCropScale,
  straightenCrop,
  turnCropLeft,
  zoomCrop,
} from './geometry.js';
import { applyPresetByIndex, initialCropState } from './state.js';

const source = { width: 4000, height: 3000 };

function start(): CropGeometry {
  return {
    flip: { horizontal: false, vertical: false },
    rotate: { quarterTurns: 0, freeAngle: 0 },
    crop: initialCropState({
      imageSize: source,
      presets: [
        [undefined, 'Custom'],
        [16 / 9, '16:9'],
        [9 / 16, '9:16'],
      ],
      filter: undefined,
    }),
  };
}

function withRect(rect: { x: number; y: number; width: number; height: number }): CropGeometry {
  const g = start();
  return { ...g, crop: { ...g.crop, rect } };
}

describe('turnCropLeft', () => {
  it('comes back to where it started after four turns', () => {
    const g = withRect({ x: 100, y: 200, width: 800, height: 600 });
    const back = turnCropLeft(turnCropLeft(turnCropLeft(turnCropLeft(g))));
    expect(back).toEqual(g);
  });

  it('moves a top-left crop to the bottom left', () => {
    const { crop } = turnCropLeft(withRect({ x: 0, y: 0, width: 1000, height: 500 }));
    expect(crop.imageSize).toEqual({ width: 3000, height: 4000 });
    expect(crop.rect).toEqual({ x: 0, y: 3000, width: 500, height: 1000 });
  });

  it('turns the shape on its side with the image', () => {
    const g = start();
    const { crop } = turnCropLeft({ ...g, crop: applyPresetByIndex(g.crop, 1) });
    expect(crop.aspectRatio).toBeCloseTo(9 / 16);
    expect(crop.activePresetIndex).toBe(2);
  });
});

describe('mirrorCrop', () => {
  it('mirrors the crop and reverses the turn', () => {
    const g = straightenCrop(turnCropLeft(start()), source, 10);
    const next = mirrorCrop(g, 'horizontal');
    expect(next.flip).toEqual({ horizontal: true, vertical: false });
    expect(next.rotate).toEqual({ quarterTurns: 1, freeAngle: -10 });
  });

  it('undoes itself', () => {
    const g = withRect({ x: 100, y: 200, width: 800, height: 600 });
    expect(mirrorCrop(mirrorCrop(g, 'vertical'), 'vertical')).toEqual(g);
  });
});

describe('straightenCrop', () => {
  it('keeps a full crop exactly full at every angle', () => {
    for (let angle = -45; angle <= 45; angle += 0.5) {
      const { crop } = straightenCrop(start(), source, angle);
      expect(crop.rect).toEqual({ x: 0, y: 0, ...crop.imageSize });
    }
  });

  it('keeps a partial crop inside the straightened image', () => {
    const { crop } = straightenCrop(
      withRect({ x: 3000, y: 2000, width: 1000, height: 1000 }),
      source,
      20,
    );
    expect(crop.rect.x + crop.rect.width).toBeLessThanOrEqual(crop.imageSize.width + 1e-6);
    expect(crop.rect.y + crop.rect.height).toBeLessThanOrEqual(crop.imageSize.height + 1e-6);
  });
});

describe('crop scale', () => {
  it('reads 0 for a full crop and round-trips', () => {
    const { crop } = start();
    expect(cropScale(crop)).toBe(0);
    expect(cropScale(setCropScale(crop, 40))).toBeCloseTo(40);
    expect(setCropScale(setCropScale(crop, 40), 0).rect).toEqual(crop.rect);
  });

  it('keeps the centre and the shape', () => {
    const { crop } = withRect({ x: 1000, y: 750, width: 2000, height: 1500 });
    const next = setCropScale(crop, 80).rect;
    expect(next.x + next.width / 2).toBeCloseTo(2000);
    expect(next.y + next.height / 2).toBeCloseTo(1500);
    expect(next.width / next.height).toBeCloseTo(4 / 3);
  });
});

describe('zoomCrop', () => {
  const { crop } = withRect({ x: 1000, y: 750, width: 2000, height: 1500 });

  it('keeps the point in its place in the frame, and the shape', () => {
    // A quarter from the left and half way down.
    const { rect } = zoomCrop(crop, 2, { x: 1500, y: 1500 });
    expect(rect.width).toBeCloseTo(1000);
    expect(rect.height).toBeCloseTo(750);
    expect((1500 - rect.x) / rect.width).toBeCloseTo(0.25);
    expect((1500 - rect.y) / rect.height).toBeCloseTo(0.5);
  });

  it('takes a point outside the frame to its nearest edge', () => {
    expect(zoomCrop(crop, 2, { x: 0, y: 0 }).rect).toMatchObject({ x: 1000, y: 750 });
  });

  it('comes to the same place in one step or in many', () => {
    let small = crop;
    for (let i = 0; i < 10; i++) small = zoomCrop(small, 1.1, { x: 1500, y: 1500 });
    const { rect } = zoomCrop(crop, 1.1 ** 10, { x: 1500, y: 1500 });
    expect(small.rect.x).toBeCloseTo(rect.x);
    expect(small.rect.width).toBeCloseTo(rect.width);
  });

  it('stays inside the picture on the way out', () => {
    const corner = withRect({ x: 0, y: 0, width: 400, height: 300 }).crop;
    const { rect } = zoomCrop(corner, 0.2, { x: 400, y: 300 });
    expect(rect).toEqual({ x: 0, y: 0, width: 2000, height: 1500 });
  });

  it('goes no further in than the Scale dial', () => {
    expect(cropScale(zoomCrop(crop, 1000, { x: 2000, y: 1500 }))).toBeCloseTo(100);
  });

  it('stops at the largest crop of its shape', () => {
    const wide = withRect({ x: 1000, y: 1000, width: 2000, height: 1000 }).crop;
    const largest = zoomCrop(wide, 0.1, { x: 2000, y: 1500 });
    expect(largest.rect).toEqual({ x: 0, y: 500, width: 4000, height: 2000 });
    expect(zoomCrop(largest, 0.9, { x: 0, y: 0 })).toBe(largest);
    expect(openCrop(largest).rect).toEqual({ x: 0, y: 0, ...source });
  });

  it('keeps a chosen shape, and a crop that may reach outside', () => {
    const fixed = applyPresetByIndex(crop, 1);
    expect(openCrop(fixed)).toBe(fixed);
    const room = { ...crop, aspectRatio: undefined, room: true };
    const largest = zoomCrop(room, 0.001, { x: 2000, y: 1500 });
    expect(largest.rect.width / largest.rect.height).toBeCloseTo(4 / 3);
    expect(openCrop(largest)).toBe(largest);
  });
});
