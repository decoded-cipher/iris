import { describe, expect, it } from 'vitest';
import type { CropGeometry } from './geometry.js';
import { cropScale, mirrorCrop, setCropScale, straightenCrop, turnCropLeft } from './geometry.js';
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
