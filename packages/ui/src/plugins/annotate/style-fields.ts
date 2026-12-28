/** Which controls the panel shows for each tool or drawing, and what they change. */

import {
  type AnnotateTool,
  boxLookOf,
  defaultStylePalette,
  reviseText,
  type Shape,
  type StylePalette,
  TEXT_LINE_HEIGHT,
} from 'iris-editor-core';

export type StyleField =
  | 'lineColor'
  | 'markerColor'
  | 'lineWidth'
  | 'ends'
  | 'fillColor'
  | 'outlineColor'
  | 'outlineWidth'
  | 'cornerRadius'
  | 'textBackground'
  | 'textColor'
  | 'font'
  | 'fontStyle'
  | 'fontSize'
  | 'lineHeight'
  | 'align'
  | 'shadow'
  | 'textOutline';

const LINE: ReadonlyArray<StyleField> = ['lineColor', 'lineWidth'];
const BOX: ReadonlyArray<StyleField> = ['fillColor', 'outlineColor', 'outlineWidth'];
const FIELDS: Record<AnnotateTool | 'emoji' | 'sticker', ReadonlyArray<StyleField>> = {
  view: [],
  freehand: LINE,
  path: LINE,
  line: LINE,
  arrow: [...LINE, 'ends'],
  highlight: ['markerColor'],
  rect: [...BOX, 'cornerRadius'],
  ellipse: BOX,
  text: [
    'textBackground',
    'textColor',
    'font',
    'fontStyle',
    'fontSize',
    'lineHeight',
    'align',
    'shadow',
    'textOutline',
  ],
  select: [],
  eraser: [],
  emoji: [],
  sticker: [],
};

/** Those of the tool, or the ones that all selected drawings have. */
export function fieldsFor(
  tool: AnnotateTool,
  selected: ReadonlyArray<Shape>,
): ReadonlyArray<StyleField> {
  const [first, ...others] = selected.map(({ kind }) => FIELDS[kind]);
  if (!first) return FIELDS[tool];
  return first.filter((field) => others.every((fields) => fields.includes(field)));
}

const SIZE_NAMES = [
  'extraSmall',
  'small',
  'mediumSmall',
  'medium',
  'mediumLarge',
  'large',
  'extraLarge',
] as const;

export interface NamedSize {
  readonly value: number;
  /** Its word in `ANNOTATE_TEXT`. Without one it shows as a percentage. */
  readonly name?: (typeof SIZE_NAMES)[number] | 'noOutline';
}

const named = (values: ReadonlyArray<number>): ReadonlyArray<NamedSize> =>
  SIZE_NAMES.map((name, index) => ({ name, value: values[index] ?? 0 }));

/** In drawing units (see `drawingUnit`). */
export const LINE_WIDTHS = named([5, 10, 20, 35, 50, 70, 100]);
export const LINE_HEIGHTS = named([0.8, 0.9, 1, TEXT_LINE_HEIGHT, 1.4, 1.6, 1.8]);
/** Percent of the picture's width and height together. */
export const FONT_SIZES: ReadonlyArray<NamedSize> = [
  1, 2, 3, 4, 5, 6, 7, 8, 10, 12, 14, 16, 18, 20, 24, 28, 32,
].map((value) => ({ value }));

/** The listed size closest to one that may have been set by dragging. */
export function nearestSize(sizes: ReadonlyArray<NamedSize>, value: number): NamedSize | undefined {
  let best: NamedSize | undefined;
  for (const size of sizes) {
    if (!best || Math.abs(size.value - value) < Math.abs(best.value - value)) best = size;
  }
  return best;
}

/** The style as the panel should show it for a selected drawing. */
export function styleOfShape(shape: Shape, style: StylePalette): StylePalette {
  switch (shape.kind) {
    case 'text':
      return {
        ...style,
        textColor: shape.color,
        fontFamily: shape.fontFamily,
        fontSize: shape.fontSize,
        fontWeight: shape.fontWeight,
        fontStyle: shape.fontStyle,
        textAlign: shape.textAlign,
        underline: shape.underline ?? false,
        strikethrough: shape.strikethrough ?? false,
        textBackground: shape.backgroundColor ?? null,
        lineHeight: shape.lineHeight ?? TEXT_LINE_HEIGHT,
        textShadow: shape.shadow ?? { ...style.textShadow, x: 0, y: 0, blur: 0 },
        textOutline: shape.outline ?? { ...style.textOutline, width: 0 },
      };
    case 'rect':
    case 'ellipse':
      return {
        ...style,
        outlineColor: shape.strokeColor,
        outlineWidth: shape.strokeWidth,
        fillColor: shape.fillColor,
        cornerRadius: shape.kind === 'rect' ? (shape.cornerRadius ?? 0) : style.cornerRadius,
      };
    case 'highlight':
      return { ...style, highlightColor: shape.color };
    case 'arrow':
      return {
        ...style,
        color: shape.color,
        strokeWidth: shape.strokeWidth,
        arrowStart: shape.startCap ?? 'none',
        arrowEnd: shape.endCap ?? 'arrow',
      };
    case 'path':
    case 'freehand':
      return { ...style, color: shape.color, strokeWidth: shape.strokeWidth };
    case 'emoji':
    case 'sticker':
      return style;
  }
}

/** Fills in what a shape has no field for; `restyleShape` never writes those back. */
const NO_STYLE = defaultStylePalette();

/** A drawing with part of its style changed. */
export function restyleShape(shape: Shape, change: Partial<StylePalette>): Shape {
  const style = { ...styleOfShape(shape, NO_STYLE), ...change };
  switch (shape.kind) {
    case 'text':
      return reviseText(shape, {
        color: style.textColor,
        fontFamily: style.fontFamily,
        fontSize: style.fontSize,
        fontWeight: style.fontWeight,
        fontStyle: style.fontStyle,
        textAlign: style.textAlign,
        underline: style.underline,
        strikethrough: style.strikethrough,
        backgroundColor: style.textBackground,
        lineHeight: style.lineHeight,
        shadow: style.textShadow,
        outline: style.textOutline,
      });
    case 'rect':
      return { ...shape, ...boxLookOf(style), cornerRadius: style.cornerRadius };
    case 'ellipse':
      return { ...shape, ...boxLookOf(style) };
    case 'highlight':
      return { ...shape, color: style.highlightColor };
    case 'arrow':
      return {
        ...shape,
        color: style.color,
        strokeWidth: style.strokeWidth,
        startCap: style.arrowStart,
        endCap: style.arrowEnd,
      };
    case 'path':
    case 'freehand':
      return { ...shape, color: style.color, strokeWidth: style.strokeWidth };
    case 'emoji':
    case 'sticker':
      return shape;
  }
}
