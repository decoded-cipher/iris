/**
 * Annotation state and pure mutators. Shapes are a flat discriminated
 * union keyed on `kind`; all coordinates are image-space pixels.
 */

import type { Point } from '../../geometry/rect.js';

export type ShapeKind =
  'text' | 'rect' | 'ellipse' | 'arrow' | 'path' | 'freehand' | 'highlight' | 'emoji' | 'sticker';

/**
 * Tools the annotation plugin exposes. `select` is the picker, and `view` moves the picture.
 * Stickers are placed from the Sticker tab's library, not drawn with a tool.
 */
export type AnnotateTool =
  Exclude<ShapeKind, 'emoji' | 'sticker'> | 'select' | 'line' | 'eraser' | 'view';

/** What an arrow or line draws at one of its ends. */
export type ArrowEnd =
  | 'none'
  | 'arrow'
  | 'arrow-outline'
  | 'circle'
  | 'circle-outline'
  | 'square'
  | 'square-outline'
  | 'bar';

interface ShapeBase {
  /** Stable per-session id; survives undo/redo. */
  readonly id: string;
  readonly kind: ShapeKind;
}

export type TextFontWeight = 'normal' | 'bold';
export type TextFontStyle = 'normal' | 'italic';
export type TextAlign = 'left' | 'center' | 'right';

export interface TextShape extends ShapeBase {
  readonly kind: 'text';
  /** Top-left anchor in image-space pixels. */
  readonly x: number;
  readonly y: number;
  readonly text: string;
  /** Font size in image-space pixels. Changed via the panel, not by handles. */
  readonly fontSize: number;
  /** CSS colour string. */
  readonly color: string;
  /** Glyph justification (multi-line text aligns relative to the anchor). */
  readonly textAlign: TextAlign;
  /** Font key from the font catalogue (see fonts.ts), e.g. `'system'`, `'inter'`. */
  readonly fontFamily: string;
  readonly fontWeight: TextFontWeight;
  readonly fontStyle: TextFontStyle;
  readonly underline?: boolean;
  readonly strikethrough?: boolean;
  /** Behind the text; missing or `null` means none. */
  readonly backgroundColor?: string | null;
  /** Multiple of the font size. */
  readonly lineHeight?: number;
  /** Lines break to fit this width; missing means only at a new line. */
  readonly wrapWidth?: number | undefined;
  readonly shadow?: TextShadow;
  readonly outline?: TextOutline;
  readonly flipX?: boolean;
  readonly rotation?: number;
}

/** Distances are shares of the font size. */
export interface TextShadow {
  readonly x: number;
  readonly y: number;
  readonly blur: number;
  readonly color: string;
}

export interface TextOutline {
  /** Share of the font size. */
  readonly width: number;
  readonly color: string;
}

export interface RectShape extends ShapeBase {
  readonly kind: 'rect';
  readonly x: number;
  readonly y: number;
  /** Non-negative after gesture commit; may be negative mid-drag. */
  readonly width: number;
  readonly height: number;
  readonly strokeColor: string;
  readonly strokeWidth: number;
  /** `null` means "no fill". */
  readonly fillColor: string | null;
  /** Share of the shorter side, up to 0.5. */
  readonly cornerRadius?: number;
  readonly rotation?: number;
}

export interface EllipseShape extends ShapeBase {
  readonly kind: 'ellipse';
  /** Bounding-box top-left; the ellipse fits inside the box. */
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly strokeColor: string;
  readonly strokeWidth: number;
  readonly fillColor: string | null;
  readonly rotation?: number;
}

/** A straight segment. The Line tool makes one with `none` at both ends. */
export interface ArrowShape extends ShapeBase {
  readonly kind: 'arrow';
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
  readonly color: string;
  readonly strokeWidth: number;
  /** Drawn at (x1, y1); defaults to `none`. */
  readonly startCap?: ArrowEnd;
  /** Drawn at (x2, y2); defaults to `arrow`. */
  readonly endCap?: ArrowEnd;
}

/** Straight segments through two or more placed points. */
export interface PathShape extends ShapeBase {
  readonly kind: 'path';
  readonly points: ReadonlyArray<Point>;
  readonly color: string;
  readonly strokeWidth: number;
}

export interface FreehandShape extends ShapeBase {
  readonly kind: 'freehand';
  /** Decimated raw points in image-space; smoothing happens at render time. */
  readonly points: ReadonlyArray<Point>;
  readonly color: string;
  readonly strokeWidth: number;
}

export interface HighlightShape extends ShapeBase {
  readonly kind: 'highlight';
  readonly points: ReadonlyArray<Point>;
  /** Opaque hex; drawn at `HIGHLIGHT_ALPHA` with `multiply` blending. */
  readonly color: string;
  readonly strokeWidth: number;
}

export interface EmojiShape extends ShapeBase {
  readonly kind: 'emoji';
  /** Top-left of the (square) sticker box, in image-space pixels. */
  readonly x: number;
  readonly y: number;
  /** The emoji character; drawn with the OS colour-emoji font at paint time. */
  readonly emoji: string;
  /** Box edge length in image-space pixels; the glyph is drawn at this size. */
  readonly size: number;
  /** Clockwise rotation in degrees about the box centre (0 = upright). */
  readonly rotation: number;
  readonly flipX?: boolean;
}

/**
 * An image placed on the canvas: a bundled sticker, an EU AI-content label,
 * or a user upload. `src` is always a `data:` URL so drawing it never taints
 * the bake canvas, and so the shape survives `structuredClone` into the chain.
 */
export interface StickerShape extends ShapeBase {
  readonly kind: 'sticker';
  /** Top-left of the (unrotated) sticker box, in image-space pixels. */
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly src: string;
  /** Human-readable name used for announcements, e.g. "AI generated". */
  readonly label: string;
  /** Clockwise rotation in degrees about the box centre (0 = upright). */
  readonly rotation: number;
  readonly flipX?: boolean;
}

export type Shape =
  | TextShape
  | RectShape
  | EllipseShape
  | ArrowShape
  | PathShape
  | FreehandShape
  | HighlightShape
  | EmojiShape
  | StickerShape;

/** Shapes made of points. They carry their angle in them; the others have a `rotation`. */
export type LineShape = ArrowShape | PathShape | FreehandShape | HighlightShape;

export function isLine(shape: Shape): shape is LineShape {
  return 'points' in shape || shape.kind === 'arrow';
}

export interface StylePalette {
  /** Lines, arrows and drawn strokes. */
  readonly color: string;
  /** Marker colour for the Highlight tool, as an opaque hex. */
  readonly highlightColor: string;
  readonly strokeWidth: number;
  /** Used for new rect/ellipse fills; `null` = unfilled. */
  readonly fillColor: string | null;
  /** Outline of new rectangles and ellipses; a width of 0 draws none. */
  readonly outlineColor: string;
  readonly outlineWidth: number;
  readonly cornerRadius: number;
  readonly textColor: string;
  readonly textBackground: string | null;
  readonly lineHeight: number;
  readonly underline: boolean;
  readonly strikethrough: boolean;
  readonly textShadow: TextShadow;
  readonly textOutline: TextOutline;
  /** Used for new text shapes. In image-space pixels. */
  readonly fontSize: number;
  /** Font key for new text shapes (see fonts.ts). */
  readonly fontFamily: string;
  readonly fontWeight: TextFontWeight;
  readonly fontStyle: TextFontStyle;
  readonly textAlign: TextAlign;
  /** Ends for new shapes drawn with the Arrow tool. */
  readonly arrowStart: ArrowEnd;
  readonly arrowEnd: ArrowEnd;
}

export interface AnnotateState {
  readonly shapes: ReadonlyArray<Shape>;
  /** In no particular order. Looking around, not an edit: never saved, never undone on its own. */
  readonly selectedIds: ReadonlyArray<string>;
  readonly activeTool: AnnotateTool;
  /** Path still taking points; kept here so undo can step back into it. */
  readonly draftPathId?: string | null;
  readonly currentStyle: StylePalette;
  /** Image pixels per size step, so text and strokes look the same on any photo. Defaults to 1. */
  readonly unit?: number;
  /** Image-space dimensions of the picture the tool shows. */
  readonly imageSize: { readonly width: number; readonly height: number };
  /** Monotonic counter used to mint shape ids. Never decreases. */
  readonly nextShapeNumber: number;
}

export const DEFAULT_HIGHLIGHT_COLOR = '#ffeb3b';
/** Highlights are drawn at this strength with `multiply` blending. */
export const HIGHLIGHT_ALPHA = 0.35;
export const HIGHLIGHT_DEFAULT_STROKE = 18;
export const FREEHAND_DEFAULT_STROKE = 6;
/** Share of the picture's width and height together. */
export const TEXT_DEFAULT_SHARE = 0.04;
export const DEFAULT_PALETTE_COLOR = '#ffffff';
export const DEFAULT_STROKE_WIDTH = 10;
/** Line height of a text that doesn't set its own, as a multiple of the font size. */
export const TEXT_LINE_HEIGHT = 1.2;

/** Default font key for new text shapes; resolves to the system stack. */
export const DEFAULT_FONT_KEY = 'system';

/** Smallest font size in image-space pixels that dragging a corner gives. */
export const TEXT_MIN_SIZE = 4;
/** Smallest emoji sticker edge in image-space pixels (floor for handle resize). */
export const EMOJI_MIN_SIZE = 8;
/**
 * Largest emoji edge, in drawing units (see `drawingUnit`). Apple's emoji font is a
 * bitmap of 160px at most, so a larger glyph would look blurred when the picture is
 * shown at its usual width.
 */
export const EMOJI_MAX_SIZE = 160;

/** Image width that sizes are chosen for; larger photos scale them up. */
const REFERENCE_SIDE = 1200;

/** Image pixels in one step of the size controls. Never below 1. */
export function drawingUnit(imageSize: {
  readonly width: number;
  readonly height: number;
}): number {
  return Math.max(1, Math.max(imageSize.width, imageSize.height) / REFERENCE_SIDE);
}

/** Default edge length for a freshly placed emoji. */
export function defaultEmojiSize(imageSize: {
  readonly width: number;
  readonly height: number;
}): number {
  const shortEdge = Math.min(imageSize.width, imageSize.height);
  return Math.min(
    EMOJI_MAX_SIZE * drawingUnit(imageSize),
    Math.max(64, Math.round(shortEdge * 0.2)),
  );
}

/** Wrap an angle in degrees into the [0, 360) range. */
export function normalizeAngle(degrees: number): number {
  // One in range stays exact; the sum below rounds.
  return degrees > 0 && degrees < 360 ? degrees : ((degrees % 360) + 360) % 360;
}

/** Place `emoji` centred on the image at `defaultEmojiSize`. */
export function createCenteredEmoji(
  emoji: string,
  ctx: {
    readonly imageSize: { readonly width: number; readonly height: number };
    readonly id: string;
  },
): EmojiShape {
  const { imageSize, id } = ctx;
  const size = defaultEmojiSize(imageSize);
  return {
    id,
    kind: 'emoji',
    x: Math.round((imageSize.width - size) / 2),
    y: Math.round((imageSize.height - size) / 2),
    emoji,
    size,
    rotation: 0,
  };
}

/** Smallest sticker edge (either axis) in image-space pixels; floor for handle resize. */
export const STICKER_MIN_SIZE = 8;

/** What the library hands to `createCenteredSticker`: the asset and its intrinsic size. */
export interface StickerAsset {
  readonly src: string;
  readonly label: string;
  /** Intrinsic width in pixels; only the ratio to `height` matters. */
  readonly width: number;
  readonly height: number;
}

/**
 * Place `asset` centred on the image, sized so its longer side is 30% of the
 * image's shorter edge (never below 48 px) and its shorter side is at least
 * `STICKER_MIN_SIZE`. Width and height keep the asset's exact ratio and stay
 * unrounded: every later resize scales from them, so rounding here would skew
 * the artwork a little more with each edit.
 */
export function createCenteredSticker(
  asset: StickerAsset,
  ctx: {
    readonly imageSize: { readonly width: number; readonly height: number };
    readonly id: string;
  },
): StickerShape {
  const { imageSize, id } = ctx;
  const target = Math.max(48, Math.round(Math.min(imageSize.width, imageSize.height) * 0.3));
  const assetWidth = Math.max(asset.width, 1);
  const assetHeight = Math.max(asset.height, 1);
  const scale = Math.max(
    target / Math.max(assetWidth, assetHeight),
    STICKER_MIN_SIZE / Math.min(assetWidth, assetHeight),
  );
  const width = assetWidth * scale;
  const height = assetHeight * scale;
  return {
    id,
    kind: 'sticker',
    x: Math.round((imageSize.width - width) / 2),
    y: Math.round((imageSize.height - height) / 2),
    width,
    height,
    src: asset.src,
    label: asset.label,
    rotation: 0,
  };
}

export function defaultStylePalette(unit = 1, fontSize = 76 * unit): StylePalette {
  return {
    color: DEFAULT_PALETTE_COLOR,
    strokeWidth: DEFAULT_STROKE_WIDTH * unit,
    highlightColor: DEFAULT_HIGHLIGHT_COLOR,
    fillColor: '#ffffff',
    outlineColor: '#ffffff',
    outlineWidth: 0,
    cornerRadius: 0,
    textColor: '#000000',
    textBackground: null,
    lineHeight: TEXT_LINE_HEIGHT,
    underline: false,
    strikethrough: false,
    textShadow: { x: 0, y: 0, blur: 0, color: '#00000080' },
    textOutline: { width: 0, color: '#ffffff' },
    fontSize,
    fontFamily: DEFAULT_FONT_KEY,
    fontWeight: 'normal',
    fontStyle: 'normal',
    textAlign: 'left',
    arrowStart: 'none',
    arrowEnd: 'arrow',
  };
}

/**
 * Fill any missing font fields on a text shape with defaults. Defensive
 * against partial literals (tests) and stale undo snapshots from a prior dev
 * build during hot reload. Saved edits are checked when they are opened, so
 * this is a safety net, not a schema migration.
 */
export function normalizeTextShape(shape: TextShape): TextShape {
  if (
    typeof shape.fontFamily === 'string' &&
    (shape.fontWeight === 'normal' || shape.fontWeight === 'bold') &&
    (shape.fontStyle === 'normal' || shape.fontStyle === 'italic')
  ) {
    return shape;
  }
  return {
    ...shape,
    fontFamily: typeof shape.fontFamily === 'string' ? shape.fontFamily : DEFAULT_FONT_KEY,
    fontWeight: shape.fontWeight === 'bold' ? 'bold' : 'normal',
    fontStyle: shape.fontStyle === 'italic' ? 'italic' : 'normal',
  };
}

export interface InitialAnnotateStateInput {
  /** The font key new texts start with. */
  readonly fontFamily?: string | undefined;
  readonly imageSize: { readonly width: number; readonly height: number };
}

export function initialAnnotateState(input: InitialAnnotateStateInput): AnnotateState {
  const unit = drawingUnit(input.imageSize);
  const { width, height } = input.imageSize;
  const fontSize = Math.max(8, Math.round((width + height) * TEXT_DEFAULT_SHARE));
  const style = defaultStylePalette(unit, fontSize);
  return {
    shapes: [],
    selectedIds: [],
    activeTool: 'freehand',
    currentStyle: { ...style, fontFamily: input.fontFamily ?? style.fontFamily },
    unit,
    imageSize: input.imageSize,
    nextShapeNumber: 1,
  };
}

/** Allocate a new shape id from the monotonic counter; caller threads `nextShapeNumber` back into state. */
export function mintShapeId(state: AnnotateState): {
  id: string;
  nextShapeNumber: number;
} {
  return {
    id: `s_${state.nextShapeNumber.toString(36)}`,
    nextShapeNumber: state.nextShapeNumber + 1,
  };
}

export function setActiveTool(state: AnnotateState, tool: AnnotateTool): AnnotateState {
  if (state.activeTool === tool) return state;
  // Switching to a drawing tool deselects so the next drag starts a new shape.
  return { ...state, activeTool: tool, selectedIds: tool === 'select' ? state.selectedIds : [] };
}

export function setStyle(state: AnnotateState, partial: Partial<StylePalette>): AnnotateState {
  return { ...state, currentStyle: { ...state.currentStyle, ...partial } };
}

/** Select these shapes and no others. */
export function selectShapes(state: AnnotateState, ids: ReadonlyArray<string>): AnnotateState {
  const { selectedIds } = state;
  if (ids.length === selectedIds.length && ids.every((id) => selectedIds.includes(id))) {
    return state;
  }
  return { ...state, selectedIds: [...new Set(ids)] };
}

/** Add a shape to the selection, or take it out. */
export function toggleShape(state: AnnotateState, id: string): AnnotateState {
  const others = state.selectedIds.filter((other) => other !== id);
  return selectShapes(
    state,
    others.length < state.selectedIds.length ? others : [...state.selectedIds, id],
  );
}

/** The selected shapes, from the back to the front. */
export function selectedShapesOf({ shapes, selectedIds }: AnnotateState): ReadonlyArray<Shape> {
  if (selectedIds.length === 0) return [];
  return shapes.filter(({ id }) => selectedIds.includes(id));
}

/** The selected shape when there is exactly one. */
export function selectedShapeOf(state: AnnotateState): Shape | null {
  const [shape, ...others] = selectedShapesOf(state);
  return shape && others.length === 0 ? shape : null;
}

/** Add a shape on top and select it. */
export function addShape(state: AnnotateState, shape: Shape): AnnotateState {
  return { ...state, shapes: [...state.shapes, shape], selectedIds: [shape.id] };
}

export function replaceShape(state: AnnotateState, shape: Shape): AnnotateState {
  return replaceShapes(state, [shape]);
}

/** Put changed shapes in the place of the ones with the same ids. */
export function replaceShapes(state: AnnotateState, changed: ReadonlyArray<Shape>): AnnotateState {
  const byId = new Map(changed.map((shape) => [shape.id, shape]));
  if (!state.shapes.some(({ id }) => byId.has(id))) return state;
  return { ...state, shapes: state.shapes.map((shape) => byId.get(shape.id) ?? shape) };
}

export function deleteShapes(state: AnnotateState, ids: ReadonlyArray<string>): AnnotateState {
  const kept = state.shapes.filter(({ id }) => !ids.includes(id));
  if (kept.length === state.shapes.length) return state;
  return {
    ...state,
    shapes: kept,
    selectedIds: state.selectedIds.filter((id) => !ids.includes(id)),
  };
}

/** Normalise a rect extent so `width`/`height` are non-negative after a sign-flip drag. */
export function normaliseRectExtent(extent: {
  x: number;
  y: number;
  width: number;
  height: number;
}): { x: number; y: number; width: number; height: number } {
  let { x, y, width, height } = extent;
  if (width < 0) {
    x += width;
    width = -width;
  }
  if (height < 0) {
    y += height;
    height = -height;
  }
  return { x, y, width, height };
}

export function translateShape(shape: Shape, dx: number, dy: number): Shape {
  switch (shape.kind) {
    case 'text':
      return { ...shape, x: shape.x + dx, y: shape.y + dy };
    case 'rect':
    case 'ellipse':
    case 'emoji':
    case 'sticker':
      return { ...shape, x: shape.x + dx, y: shape.y + dy };
    case 'arrow':
      return {
        ...shape,
        x1: shape.x1 + dx,
        y1: shape.y1 + dy,
        x2: shape.x2 + dx,
        y2: shape.y2 + dy,
      };
    case 'path':
    case 'freehand':
    case 'highlight':
      return { ...shape, points: shape.points.map((p) => ({ x: p.x + dx, y: p.y + dy })) };
    default:
      return assertNever(shape);
  }
}

/** Type-narrowing helper for exhaustive switches over `Shape`. */
export function assertNever(value: never): never {
  throw new Error(`Unhandled annotation shape kind: ${JSON.stringify(value)}`);
}

/**
 * Tools placeable from the keyboard. Path / freehand / highlight are excluded;
 * a "default at centre" instance has no honest shape for those.
 */
export type KeyboardPlaceableKind = 'text' | 'rect' | 'ellipse' | 'arrow' | 'line';

export const KEYBOARD_PLACEABLE_KINDS: ReadonlyArray<KeyboardPlaceableKind> = [
  'text',
  'rect',
  'ellipse',
  'arrow',
  'line',
];

export function isKeyboardPlaceableKind(
  kind: ShapeKind | AnnotateTool,
): kind is KeyboardPlaceableKind {
  return (KEYBOARD_PLACEABLE_KINDS as ReadonlyArray<string>).includes(kind);
}

/** The ends a shape drawn with the Arrow or Line tool starts with. */
export function arrowEndsFor(
  tool: 'arrow' | 'line',
  style: StylePalette,
): { startCap: ArrowEnd; endCap: ArrowEnd } {
  return tool === 'line'
    ? { startCap: 'none', endCap: 'none' }
    : { startCap: style.arrowStart, endCap: style.arrowEnd };
}

/** The style's own fields on a new text. */
export function textLookOf(
  style: StylePalette,
): Omit<TextShape, 'id' | 'kind' | 'x' | 'y' | 'text'> {
  return {
    fontSize: style.fontSize,
    color: style.textColor,
    textAlign: style.textAlign,
    fontFamily: style.fontFamily,
    fontWeight: style.fontWeight,
    fontStyle: style.fontStyle,
    underline: style.underline,
    strikethrough: style.strikethrough,
    backgroundColor: style.textBackground,
    lineHeight: style.lineHeight,
    shadow: style.textShadow,
    outline: style.textOutline,
  };
}

/** The style's own fields on a new rectangle or ellipse. */
export function boxLookOf(
  style: StylePalette,
): Pick<RectShape, 'strokeColor' | 'strokeWidth' | 'fillColor'> {
  return {
    strokeColor: style.outlineColor,
    strokeWidth: style.outlineWidth,
    fillColor: style.fillColor,
  };
}

export interface CreateCenteredShapeContext {
  readonly imageSize: { readonly width: number; readonly height: number };
  readonly style: StylePalette;
  readonly id: string;
}

/** A `Shape` whose kind is keyboard-placeable (rect / ellipse / arrow / text). */
export type KeyboardPlaceableShape = TextShape | RectShape | EllipseShape | ArrowShape;

export function createCenteredShape(
  kind: KeyboardPlaceableKind,
  ctx: CreateCenteredShapeContext,
): KeyboardPlaceableShape {
  const { imageSize, style, id } = ctx;
  const shortEdge = Math.min(imageSize.width, imageSize.height);
  const cx = imageSize.width / 2;
  const cy = imageSize.height / 2;

  switch (kind) {
    case 'rect':
    case 'ellipse': {
      const size = Math.max(80, Math.round(shortEdge * 0.25));
      const x = Math.round(cx - size / 2);
      const y = Math.round(cy - size / 2);
      if (kind === 'rect') {
        return {
          id,
          kind: 'rect',
          x,
          y,
          width: size,
          height: size,
          ...boxLookOf(style),
          cornerRadius: style.cornerRadius,
        };
      }
      return {
        id,
        kind: 'ellipse',
        x,
        y,
        width: size,
        height: size,
        ...boxLookOf(style),
      };
    }
    case 'arrow':
    case 'line': {
      const length = Math.max(100, Math.round(shortEdge * 0.3));
      const x1 = Math.round(cx - length / 2);
      const x2 = x1 + length;
      const y = Math.round(cy);
      return {
        id,
        kind: 'arrow',
        x1,
        y1: y,
        x2,
        y2: y,
        color: style.color,
        strokeWidth: style.strokeWidth,
        ...arrowEndsFor(kind, style),
      };
    }
    case 'text': {
      const x = Math.round(cx);
      const y = Math.round(cy - style.fontSize / 2);
      return {
        id,
        kind: 'text',
        x,
        y,
        text: '',
        ...textLookOf(style),
      };
    }
  }
}
