import { describe, expect, it } from 'vitest';
import { boundingBoxOf } from './geometry.js';
import { centerOf } from './rotate.js';
import {
  type ArrowShape,
  defaultStylePalette,
  EMOJI_MAX_SIZE,
  type EmojiShape,
  type FreehandShape,
  type RectShape,
  type Shape,
  type TextShape,
  textLookOf,
} from './state.js';
import { boundsOf, scaleShapes, turnShape } from './transform.js';

const rect: RectShape = {
  id: 'r',
  kind: 'rect',
  x: 100,
  y: 100,
  width: 40,
  height: 20,
  strokeColor: '#000000',
  strokeWidth: 2,
  fillColor: null,
};
const line: ArrowShape = {
  id: 'l',
  kind: 'arrow',
  x1: 0,
  y1: 0,
  x2: 100,
  y2: 0,
  color: '#000000',
  strokeWidth: 10,
};
const stroke: FreehandShape = {
  id: 'f',
  kind: 'freehand',
  points: [
    { x: 10, y: 10 },
    { x: 30, y: 10 },
    { x: 30, y: 50 },
  ],
  color: '#000000',
  strokeWidth: 4,
};
const text: TextShape = {
  id: 't',
  kind: 'text',
  x: 200,
  y: 50,
  text: 'Hello',
  ...textLookOf(defaultStylePalette(1, 20)),
};
const emoji: EmojiShape = {
  id: 'e',
  kind: 'emoji',
  x: 0,
  y: 0,
  emoji: '🙂',
  size: 80,
  rotation: 350,
};
const middleOf = (shape: Shape) => centerOf(boundingBoxOf(shape));

describe('boundsOf', () => {
  it('holds turned boxes and the width of lines', () => {
    expect(boundsOf([line])).toEqual({ x: -5, y: -5, width: 110, height: 10 });
    const turned = boundsOf([{ ...rect, rotation: 90 }]);
    expect(turned.x).toBeCloseTo(110);
    expect(turned.width).toBeCloseTo(20);
    expect(turned.height).toBeCloseTo(40);
    expect(boundsOf([line, rect])).toEqual({ x: -5, y: -5, width: 145, height: 125 });
  });
});

describe('turnShape', () => {
  it('turns the points of lines and strokes', () => {
    expect(turnShape(line, 90, { x: 0, y: 0 })).toMatchObject({ x1: 0, y1: 0, y2: 100 });
    const turned = turnShape(stroke, 180, { x: 0, y: 0 });
    if (turned.kind !== 'freehand') throw new Error('expected a stroke');
    expect(turned.points[2]?.x).toBeCloseTo(-30);
    expect(turned.points[2]?.y).toBeCloseTo(-50);
    expect(turned).not.toHaveProperty('rotation');
  });

  it('moves the middle of a box and adds to its angle', () => {
    const turned = turnShape(emoji, 20, { x: 140, y: 40 });
    expect(turned).toMatchObject({ size: 80, rotation: 10 });
    const angle = (20 * Math.PI) / 180;
    expect(middleOf(turned).x).toBeCloseTo(140 - 100 * Math.cos(angle));
    expect(middleOf(turned).y).toBeCloseTo(40 - 100 * Math.sin(angle));
  });

  it('leaves a box where it is when it turns about its own middle', () => {
    expect(turnShape(rect, 30, middleOf(rect))).toEqual({ ...rect, rotation: 30 });
  });
});

describe('scaleShapes', () => {
  const about = { x: 0, y: 0 };

  it('scales places, sizes and lines alike', () => {
    const [bigRect, bigStroke, bigText] = scaleShapes([rect, stroke, text], 2, about);
    expect(bigRect).toMatchObject({ x: 200, y: 200, width: 80, height: 40, strokeWidth: 4 });
    expect(bigStroke).toMatchObject({ strokeWidth: 8, points: [{ x: 20 }, { x: 60 }, { y: 100 }] });
    expect(bigText).toMatchObject({ fontSize: 40 });
    if (!bigText) throw new Error('expected a text');
    expect(middleOf(bigText).x).toBeCloseTo(middleOf(text).x * 2);
    expect(middleOf(bigText).y).toBeCloseTo(middleOf(text).y * 2);
  });

  it('stops all of them where the first one reaches its largest or smallest size', () => {
    const [face, box] = scaleShapes([emoji, rect], 50, about);
    expect(face).toMatchObject({ size: EMOJI_MAX_SIZE });
    expect(box).toMatchObject({ width: 80 });
    const [letters, small] = scaleShapes([text, rect], 0, about);
    expect(letters).toMatchObject({ fontSize: 4 });
    expect(small).toMatchObject({ width: 8 });
  });
});
