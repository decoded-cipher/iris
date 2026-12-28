import { describe, expect, it } from 'vitest';
import type { Point } from '../geometry/rect.js';
import { boundingBoxOf } from '../plugins/annotate/geometry.js';
import { centerOf, rotateAbout, rotationOf } from '../plugins/annotate/rotate.js';
import {
  type ArrowShape,
  defaultStylePalette,
  type RectShape,
  type Shape,
  type StickerShape,
  type TextShape,
  textLookOf,
} from '../plugins/annotate/state.js';
import { initialFlipState } from '../plugins/flip/state.js';
import type { RedactRegion } from '../plugins/redact/state.js';
import { followPlacement } from './follow.js';
import {
  moveRegion,
  moveShape,
  type Placement,
  type PlacementInput,
  placementMatrix,
  placementOf,
} from './placement.js';

const SOURCE = { width: 400, height: 200 };
const UPRIGHT = { quarterTurns: 0, freeAngle: 0 } as const;

const place = (input: Partial<PlacementInput> = {}): Placement =>
  placementOf({ source: SOURCE, flip: initialFlipState(), rotate: UPRIGHT, ...input });

const arrow: ArrowShape = {
  id: 'a',
  kind: 'arrow',
  x1: 100,
  y1: 50,
  x2: 200,
  y2: 60,
  color: '#ff0000',
  strokeWidth: 4,
};
const rect: RectShape = {
  id: 'r',
  kind: 'rect',
  x: 100,
  y: 50,
  width: 40,
  height: 20,
  strokeColor: '#ff0000',
  strokeWidth: 4,
  fillColor: null,
};
const region: RedactRegion = {
  id: 'x',
  mode: 'solid',
  x: 100,
  y: 50,
  width: 40,
  height: 20,
  color: '#000000',
};

const text: TextShape = {
  id: 't',
  kind: 'text',
  x: 60,
  y: 30,
  text: 'Hello',
  rotation: 20,
  ...textLookOf(defaultStylePalette(1, 20)),
};
const sticker: StickerShape = {
  id: 's',
  kind: 'sticker',
  x: 200,
  y: 80,
  width: 60,
  height: 40,
  src: 'data:,',
  label: 'Star',
  rotation: 300,
  flipX: true,
};

/** Where a point of an upright shape is painted. */
function painted(shape: Shape, point: Point): Point {
  const middle = centerOf(boundingBoxOf(shape));
  const flipped = 'flipX' in shape && shape.flipX;
  const seen = flipped ? { x: 2 * middle.x - point.x, y: point.y } : point;
  return rotateAbout(seen, middle, rotationOf(shape));
}

describe('moveShape', () => {
  const ways: Array<Partial<PlacementInput>> = [
    { rotate: { quarterTurns: 1, freeAngle: 0 } },
    { rotate: { quarterTurns: 3, freeAngle: 12.5 } },
    { flip: { horizontal: true, vertical: false } },
    { flip: { horizontal: false, vertical: true } },
    { flip: { horizontal: true, vertical: true } },
    { flip: { horizontal: false, vertical: true }, rotate: { quarterTurns: 2, freeAngle: -30 } },
  ];

  it.each(ways)('paints text and stickers on the same content in %j', (way) => {
    const to = place(way);
    const m = placementMatrix(to);
    for (const shape of [text, sticker]) {
      const moved = moveShape(shape, place(), to);
      const [from, now] = [boundingBoxOf(shape), boundingBoxOf(moved)];
      for (const [across, down] of [
        [0, 0],
        [1, 0],
        [0.3, 1],
      ] as const) {
        const before = painted(shape, {
          x: from.x + from.width * across,
          y: from.y + from.height * down,
        });
        const after = painted(moved, {
          x: now.x + now.width * across,
          y: now.y + now.height * down,
        });
        expect(after.x).toBeCloseTo(m.a * before.x + m.c * before.y + m.e);
        expect(after.y).toBeCloseTo(m.b * before.x + m.d * before.y + m.f);
      }
    }
  });

  it('turns a box as much as the picture is straightened', () => {
    const tilted = place({ rotate: { quarterTurns: 0, freeAngle: 10 } });
    const moved = moveShape(rect, place(), tilted);
    expect(moved).toMatchObject({ width: 40, height: 20 });
    expect(rotationOf(moved)).toBeCloseTo(10);
  });

  it('follows a crop', () => {
    const cropped = place({ crop: { x: 50, y: 20, width: 200, height: 100 } });
    expect(moveShape(rect, place(), cropped)).toMatchObject({ x: 50, y: 30 });
  });

  it('follows a quarter turn exactly, swapping the sides of a box', () => {
    const turned = place({ rotate: { quarterTurns: 1, freeAngle: 0 } });
    // The centre (120, 60) lands at (200 - 60, 120).
    expect(moveShape(rect, place(), turned)).toMatchObject({
      x: 130,
      y: 100,
      width: 20,
      height: 40,
    });
    expect(moveShape(arrow, place(), turned)).toMatchObject({ x1: 150, y1: 100, x2: 140, y2: 200 });
  });

  it('turns the other way in a mirror', () => {
    const flipped = place({ flip: { horizontal: true, vertical: false } });
    expect(moveShape({ ...rect, rotation: 30 }, place(), flipped)).toMatchObject({ rotation: 330 });
  });

  it('mirrors around the picture', () => {
    const flipped = place({ flip: { horizontal: true, vertical: false } });
    expect(moveShape(arrow, place(), flipped)).toMatchObject({ x1: 300, y1: 50, x2: 200, y2: 60 });
  });

  it('moves with the picture when a frame is added around it', () => {
    const framed = place({ frame: { presetId: 'polaroid', color: '#ffffff' } });
    expect(moveShape(rect, place(), framed)).toMatchObject({
      x: rect.x + framed.inset.x,
      y: rect.y + framed.inset.y,
    });
  });

  it('keeps a caption on the frame when the picture is cropped', () => {
    const frame = { presetId: 'polaroid', color: '#ffffff' } as const;
    const before = place({ frame });
    const caption = { ...rect, x: before.size.width / 2 - 20, y: before.size.height - 25 };
    const after = place({ frame, crop: { x: 0, y: 0, width: 200, height: 200 } });
    const moved = moveShape(caption, before, after);
    expect(moved).toMatchObject({ x: after.size.width / 2 - 20 });
    if (moved.kind !== 'rect') throw new Error('expected a rect');
    expect(moved.y).toBeGreaterThan(after.inset.y + after.crop.height);
  });
});

describe('moveRegion', () => {
  it('turns with the picture, so it covers the same content', () => {
    const moved = moveRegion(
      region,
      place(),
      place({ rotate: { quarterTurns: 0, freeAngle: 10 } }),
    );
    expect(moved).toMatchObject({ width: 40, height: 20, rotation: 10 });
  });

  it('stays upright after a quarter turn, and turns the other way in a mirror', () => {
    const turned = moveRegion(
      region,
      place(),
      place({ rotate: { quarterTurns: 1, freeAngle: 0 } }),
    );
    expect(turned).toMatchObject({ width: 20, height: 40 });
    expect(turned.rotation).toBeUndefined();
    const mirror = place({ flip: { horizontal: true, vertical: false } });
    const mirrored = moveRegion({ ...region, rotation: 30 }, place(), mirror);
    expect(mirrored.rotation).toBeCloseTo(330);
  });

  it('keeps an area that is cropped off, so it is still hidden if the crop is undone', () => {
    const cropped = place({ crop: { x: 200, y: 100, width: 200, height: 100 } });
    const moved = moveRegion(region, place(), cropped);
    expect(moved).toMatchObject({ x: -100, y: -50, width: 40, height: 20 });
    expect(moveRegion(moved, cropped, place())).toEqual(region);
  });
});

describe('followPlacement', () => {
  const tilt = (freeAngle: number): Placement => place({ rotate: { quarterTurns: 0, freeAngle } });

  it('moves from where the user left it, so tilting back and forth changes nothing', () => {
    let state = {
      items: [region] as readonly RedactRegion[],
      followed: { placement: place(), origins: {} },
    };
    for (const angle of [5, -12, 30, 0]) {
      state = followPlacement(state.items, state.followed, tilt(angle), moveRegion);
    }
    expect(state.items).toEqual([region]);
  });

  it('starts again from an item the user edited since', () => {
    const start = { placement: place(), origins: {} };
    const tilted = followPlacement([region], start, tilt(20), moveRegion);
    const edited = tilted.items.map((item) => ({ ...item, width: 10, height: 10 }));
    const back = followPlacement(edited, tilted.followed, place(), moveRegion);
    expect(back.items[0]?.width).toBeLessThan(region.width);
  });
});
