import { describe, expect, it } from 'vitest';
import { hitTest } from './hit-test.js';
import { arrowEndsFor, createCenteredShape, defaultStylePalette, type PathShape } from './state.js';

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
});
