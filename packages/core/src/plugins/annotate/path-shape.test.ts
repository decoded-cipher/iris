import { describe, expect, it } from 'vitest';
import { boundingBoxOf } from './geometry.js';
import { hitTest } from './hit-test.js';
import {
  type ArrowShape,
  arrowEndsFor,
  createCenteredShape,
  defaultStylePalette,
  mirrorShape,
  type PathShape,
  rotateShape,
  translateShape,
} from './state.js';

const size = { width: 200, height: 100 };
const path: PathShape = {
  id: 'p',
  kind: 'path',
  points: [
    { x: 10, y: 10 },
    { x: 60, y: 10 },
    { x: 60, y: 40 },
  ],
  color: '#ff0000',
  strokeWidth: 4,
};

describe('path shapes', () => {
  it('is picked on a segment but not across the gap between its ends', () => {
    expect(hitTest(path, { x: 35, y: 12 })).toBe(true);
    expect(hitTest(path, { x: 30, y: 30 })).toBe(false);
  });

  it('moves, mirrors and turns point by point', () => {
    expect(boundingBoxOf(translateShape(path, 5, 5))).toEqual({
      x: 15,
      y: 15,
      width: 50,
      height: 30,
    });
    expect(mirrorShape(path, 'horizontal', size)).toMatchObject({
      points: [
        { x: 190, y: 10 },
        { x: 140, y: 10 },
        { x: 140, y: 40 },
      ],
    });
    expect(mirrorShape(path, 'vertical', size)).toMatchObject({
      points: [
        { x: 10, y: 90 },
        { x: 60, y: 90 },
        { x: 60, y: 60 },
      ],
    });
    expect(rotateShape(path, 1, size)).toMatchObject({
      points: [
        { x: 90, y: 10 },
        { x: 90, y: 60 },
        { x: 60, y: 60 },
      ],
    });
  });
});

describe('arrow ends', () => {
  const style = { ...defaultStylePalette(), arrowStart: 'circle' as const };

  it('gives the Line tool plain ends whatever the arrow style is', () => {
    expect(arrowEndsFor('line', style)).toEqual({ startCap: 'none', endCap: 'none' });
    expect(arrowEndsFor('arrow', style)).toEqual({ startCap: 'circle', endCap: 'arrow' });
    expect(createCenteredShape('line', { imageSize: size, style, id: 'l' })).toMatchObject({
      kind: 'arrow',
      startCap: 'none',
      endCap: 'none',
    });
  });

  it('keeps each end with its point when mirrored', () => {
    const arrow: ArrowShape = {
      id: 'a',
      kind: 'arrow',
      x1: 10,
      y1: 10,
      x2: 60,
      y2: 10,
      color: '#000000',
      strokeWidth: 2,
      startCap: 'bar',
      endCap: 'circle',
    };
    expect(mirrorShape(arrow, 'horizontal', size)).toMatchObject({
      x1: 190,
      x2: 140,
      startCap: 'bar',
      endCap: 'circle',
    });
  });
});
