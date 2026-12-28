/** What a saved drawing must look like, for each kind. */

import type { Point } from '../geometry/rect.js';
import { fontStackFor, isFontFamily } from '../plugins/annotate/fonts.js';
import type { ArrowEnd, Shape, ShapeKind } from '../plugins/annotate/state.js';
import {
  between,
  type Fields,
  flag,
  listOf,
  number,
  object,
  oneOf,
  optional,
  orNull,
  positive,
  type Read,
  recordOf,
  text,
  textThat,
  wrong,
} from './reader.js';

/** A drawing without its id, which only means something in the editor that made it. */
export type SavedShape = WithoutId<Shape>;
type WithoutId<T> = T extends unknown ? Omit<T, 'id'> : never;
type Saved<K extends ShapeKind> = WithoutId<Extract<Shape, { kind: K }>>;

/** Only hex, as anything else could make a page ask for an address. */
export const color = textThat((value) => /^#([\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i.test(value));

/** Zero for none. */
const thickness = between(0, Number.MAX_VALUE);
const share = between(0, 1);
const font = textThat((family) => isFontFamily(fontStackFor(family)));
/** Never an address: it would be asked for, and could keep the picture from being saved. */
const image = textThat((src) => /^data:image\//i.test(src));

const readPoints = listOf(object<Point>({ x: number, y: number }));
const points: Read<readonly Point[]> = (value, path) => {
  const list = readPoints(value, path);
  return list.length > 0 ? list : wrong(path);
};

const arrowEnd = oneOf<ArrowEnd>(
  'none',
  'arrow',
  'arrow-outline',
  'circle',
  'circle-outline',
  'square',
  'square-outline',
  'bar',
);

const box = { x: number, y: number, width: number, height: number };
const outlined = { strokeColor: color, strokeWidth: thickness, fillColor: orNull(color) };
const stroke = { points, color, strokeWidth: thickness };

const SHAPES: { readonly [K in ShapeKind]: Fields<Saved<K>> } = {
  text: {
    kind: oneOf('text'),
    x: number,
    y: number,
    text,
    fontSize: positive,
    color,
    textAlign: oneOf('left', 'center', 'right'),
    fontFamily: font,
    fontWeight: oneOf('normal', 'bold'),
    fontStyle: oneOf('normal', 'italic'),
    underline: optional(flag),
    strikethrough: optional(flag),
    backgroundColor: optional(orNull(color)),
    lineHeight: optional(positive),
    wrapWidth: optional(thickness),
    shadow: optional(object({ x: number, y: number, blur: thickness, color })),
    outline: optional(object({ width: share, color })),
    flipX: optional(flag),
    rotation: optional(number),
  },
  rect: {
    kind: oneOf('rect'),
    ...box,
    ...outlined,
    cornerRadius: optional(between(0, 0.5)),
    rotation: optional(number),
  },
  ellipse: { kind: oneOf('ellipse'), ...box, ...outlined, rotation: optional(number) },
  arrow: {
    kind: oneOf('arrow'),
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    color,
    strokeWidth: thickness,
    startCap: optional(arrowEnd),
    endCap: optional(arrowEnd),
  },
  path: { kind: oneOf('path'), ...stroke },
  freehand: { kind: oneOf('freehand'), ...stroke },
  highlight: { kind: oneOf('highlight'), ...stroke },
  emoji: {
    kind: oneOf('emoji'),
    x: number,
    y: number,
    emoji: text,
    size: positive,
    rotation: number,
    flipX: optional(flag),
  },
  sticker: {
    kind: oneOf('sticker'),
    ...box,
    src: image,
    label: text,
    rotation: number,
    flipX: optional(flag),
  },
};

export const shape: Read<SavedShape> = (value, path) => {
  const { kind } = recordOf(value, path);
  if (typeof kind !== 'string' || !Object.hasOwn(SHAPES, kind)) return wrong(`${path}.kind`);
  // The kinds share no reader, so the type can't follow the one chosen here.
  return object(SHAPES[kind as ShapeKind] as Fields<SavedShape>)(value, path);
};
