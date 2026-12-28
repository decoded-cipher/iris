import { describe, expect, it } from 'vitest';
import { EDITS_VERSION, readSavedEdits } from './saved-edits.js';

const TONE = {
  brightness: 0,
  contrast: 0,
  saturation: 0,
  exposure: 0,
  temperature: 0,
  gamma: 0,
  clarity: 0,
  vignette: 0,
};

/** As version 1 saved them. Pages keep these, so it must stay readable: never edit it. */
const VERSION_1 = {
  version: 1,
  picture: { width: 1200, height: 800 },
  flip: { horizontal: true, vertical: false },
  rotate: { quarterTurns: 1, freeAngle: -12.5 },
  crop: { x: -10, y: 20.5, width: 400, height: 300, ratio: 4 / 3, room: true, round: true },
  filter: { ...TONE, saturation: -100 },
  finetune: { ...TONE, vignette: 40 },
  redact: [
    { x: 1, y: 2, width: 30, height: 40, mode: 'solid', color: '#000000' },
    { x: 5, y: 6, width: 70, height: 80, rotation: 0.5, mode: 'blur', color: '#112233' },
  ],
  fill: { color: '#ffffff80' },
  frame: { presetId: 'zebra', color: '#fff', size: 3, offset: 25, spacing: 13, amount: 2 },
  annotate: [
    {
      kind: 'text',
      x: 10,
      y: 20,
      text: 'Hi\nthere',
      fontSize: 32,
      color: '#ff0000',
      textAlign: 'center',
      fontFamily: 'inter',
      fontWeight: 'bold',
      fontStyle: 'italic',
      underline: true,
      strikethrough: false,
      backgroundColor: null,
      lineHeight: 1.4,
      wrapWidth: 200,
      shadow: { x: 0.1, y: -0.1, blur: 0.2, color: '#00000080' },
      outline: { width: 0.05, color: '#fff' },
      flipX: true,
      rotation: 1,
    },
    {
      kind: 'rect',
      x: 1,
      y: 2,
      width: 3,
      height: 4,
      strokeColor: '#000',
      strokeWidth: 0,
      fillColor: '#abcdef',
      cornerRadius: 0.5,
      rotation: 0.1,
    },
    {
      kind: 'ellipse',
      x: 1,
      y: 2,
      width: 3,
      height: 4,
      strokeColor: '#000',
      strokeWidth: 2,
      fillColor: null,
    },
    {
      kind: 'arrow',
      x1: 0,
      y1: 0,
      x2: 50,
      y2: 60,
      color: '#000',
      strokeWidth: 4,
      startCap: 'none',
      endCap: 'circle-outline',
    },
    { kind: 'path', points: [{ x: 1, y: 2 }], color: '#000', strokeWidth: 4 },
    { kind: 'freehand', points: [{ x: 1, y: 2 }], color: '#000', strokeWidth: 4 },
    { kind: 'highlight', points: [{ x: 1, y: 2 }], color: '#ffff00', strokeWidth: 20 },
    { kind: 'emoji', x: 1, y: 2, emoji: '🎄', size: 40, rotation: 0, flipX: true },
    {
      kind: 'sticker',
      x: 1,
      y: 2,
      width: 30,
      height: 40,
      src: 'data:image/png;base64,AAAA',
      label: 'Logo',
      rotation: 0,
    },
  ],
  resize: { scaleX: 0.5, scaleY: 0.75, lockAspect: false, auto: 'height' },
};

const withShape = (shape: object): object => ({ ...VERSION_1, annotate: [shape] });
const [text, , , arrow, , stroke, , , sticker] = VERSION_1.annotate;

describe('readSavedEdits', () => {
  it('reads everything version 1 can hold', () => {
    expect(readSavedEdits(JSON.parse(JSON.stringify(VERSION_1)))).toEqual(VERSION_1);
  });

  it('needs only the version and the size of the picture', () => {
    const least = { version: EDITS_VERSION, picture: { width: 1, height: 1 } };
    expect(readSavedEdits(least)).toEqual(least);
  });

  it('copies only what it knows', () => {
    const read = readSavedEdits({ ...VERSION_1, note: 1, fill: { color: null, extra: 2 } });
    expect(read).not.toHaveProperty('note');
    expect(read.fill).toEqual({ color: null });
    expect(read.crop).not.toBe(VERSION_1.crop);
  });

  it('brings settings back to what the editor offers', () => {
    const read = readSavedEdits({ ...VERSION_1, rotate: { quarterTurns: 0, freeAngle: 900 } });
    expect(read.rotate?.freeAngle).toBe(45);
  });

  it.each([
    ['nothing', undefined, /they are wrong/],
    ['JSON that was not parsed', JSON.stringify(VERSION_1), /they are wrong/],
    ['a list', [], /they are wrong/],
    ['no version', { ...VERSION_1, version: undefined }, /version is wrong/],
    ['no size', { ...VERSION_1, picture: undefined }, /picture is wrong/],
    ['no width', { ...VERSION_1, crop: { ...VERSION_1.crop, width: 0 } }, /crop\.width is wrong/],
    ['no number', { ...VERSION_1, resize: { ...VERSION_1.resize, scaleX: null } }, /scaleX/],
    [
      'a turn there is none of',
      { ...VERSION_1, rotate: { quarterTurns: 5, freeAngle: 0 } },
      /Turns/,
    ],
    ['an unknown frame', { ...VERSION_1, frame: { presetId: 'x', color: '#000' } }, /presetId/],
    ['an unknown kind', withShape({ kind: 'toString' }), /annotate\[0\]\.kind is wrong/],
    ['a stroke of nothing', withShape({ ...stroke, points: [] }), /annotate\[0\]\.points/],
    ['an unknown arrow end', withShape({ ...arrow, endCap: 'x' }), /endCap/],
    ['a colour that asks for an address', withShape({ ...text, color: 'url(//x.y)' }), /color/],
    ['a sticker from an address', withShape({ ...sticker, src: 'https://x.y/z.png' }), /src/],
  ])('refuses %s', (_name, edits, message) => {
    expect(() => readSavedEdits(edits)).toThrow(message);
  });

  it('says when a newer editor saved them', () => {
    expect(() => readSavedEdits({ version: EDITS_VERSION + 1 })).toThrow(/newer version/);
  });
});
