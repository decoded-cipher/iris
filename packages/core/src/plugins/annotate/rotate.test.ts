import { describe, expect, it } from 'vitest';
import { hitTest } from './hit-test.js';
import { reviseText, rotatedCorners, rotationOf } from './rotate.js';
import { defaultStylePalette, type RectShape, type TextShape, textLookOf } from './state.js';
import { layoutTextLines } from './text-layout.js';

const rect: RectShape = {
  id: 'r',
  kind: 'rect',
  x: 0,
  y: 40,
  width: 100,
  height: 20,
  strokeColor: '#000000',
  strokeWidth: 0,
  fillColor: '#ffffff',
};
const text: TextShape = {
  id: 't',
  kind: 'text',
  x: 100,
  y: 100,
  text: 'Hello',
  ...textLookOf(defaultStylePalette(1, 20)),
};

describe('turned shapes', () => {
  it('are upright unless they say otherwise', () => {
    expect(rotationOf(rect)).toBe(0);
    expect(rotationOf({ ...rect, rotation: 30 })).toBe(30);
  });

  it('are picked where they are drawn', () => {
    const turned = { ...rect, rotation: 90 };
    expect(hitTest(turned, { x: 50, y: 5 })).toBe(true);
    expect(hitTest(turned, { x: 5, y: 50 })).toBe(false);
  });

  it('keep the first corner of a turned text when it grows', () => {
    const turned = { ...text, rotation: 40 };
    const longer = reviseText(turned, { text: 'Hello there, longer' });
    const corner = (shape: TextShape) => {
      const { width, height } = layoutTextLines(shape, (line) => line.length * 11);
      return rotatedCorners({ x: shape.x, y: shape.y, width, height }, 40)[0];
    };
    expect(corner(longer).x).toBeCloseTo(corner(turned).x);
    expect(corner(longer).y).toBeCloseTo(corner(turned).y);
  });
});

describe('text with a fixed width', () => {
  const lines = (value: string, wrapWidth: number): string[] =>
    layoutTextLines({ ...text, text: value, wrapWidth }, (line) => line.length).lines;

  it('breaks between words', () => {
    expect(lines('one two three', 7)).toEqual(['one two ', 'three']);
  });

  it('breaks a word that is too long on its own', () => {
    expect(lines('abcdefgh', 3)).toEqual(['abc', 'def', 'gh']);
  });

  it('keeps the breaks that were typed', () => {
    expect(lines('a\n\nb', 9)).toEqual(['a', '', 'b']);
  });
});
