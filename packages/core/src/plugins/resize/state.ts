/**
 * Per-axis scale factors. Output pixels are computed at bake time as
 * `round(upstream * scale)`, kept within the size limits.
 */
export interface ResizeState {
  readonly scaleX: number;
  readonly scaleY: number;
  /** Keep the shape the picture has now, stretched or not. */
  readonly lockAspect: boolean;
  /** The side that was not set, and follows the other so nothing is stretched. */
  readonly auto?: 'width' | 'height';
}

export const MAX_DIMENSION = 8000;
export const MIN_DIMENSION = 1;

export function initialResizeState(): ResizeState {
  return { scaleX: 1, scaleY: 1, lockAspect: false };
}

export function isResizeNoOp(state: ResizeState): boolean {
  return Math.abs(state.scaleX - 1) < 1e-9 && Math.abs(state.scaleY - 1) < 1e-9;
}

/** Largest side allowed: 8000 px, or more when the picture is already larger. */
function maxSide(side: number): number {
  return Math.max(MAX_DIMENSION, side);
}

interface Picture {
  readonly width: number;
  readonly height: number;
}

interface Scales {
  readonly scaleX: number;
  readonly scaleY: number;
}

/** Both scales, made smaller together until both sides are within the limit. */
function withinLimit({ scaleX, scaleY }: Scales, { width, height }: Picture): Scales {
  const shrink = Math.min(
    1,
    maxSide(width) / (width * scaleX),
    maxSide(height) / (height * scaleY),
  );
  return { scaleX: scaleX * shrink, scaleY: scaleY * shrink };
}

/** Whole output size for a picture. A kept shape holds even at the size limit. */
export function resolveOutputSize(
  state: ResizeState,
  upstream: Picture,
): { width: number; height: number } {
  const keepsShape = state.lockAspect || state.auto || state.scaleX === state.scaleY;
  const { scaleX, scaleY } = keepsShape ? withinLimit(state, upstream) : state;
  return {
    width: clampInt(upstream.width * scaleX, upstream.width),
    height: clampInt(upstream.height * scaleY, upstream.height),
  };
}

/** Set the width. The height follows if the shape is locked or the height was never set. */
export function setWidthPx(state: ResizeState, widthPx: number, upstream: Picture): ResizeState {
  if (upstream.width <= 0) return state;
  const scaleX = clampInt(widthPx, upstream.width) / upstream.width;
  const { auto, ...set } = state;
  if (state.lockAspect) {
    const scaleY = (state.scaleY / state.scaleX) * scaleX;
    return { ...set, ...withinLimit({ scaleX, scaleY }, upstream) };
  }
  if (auto === 'height' || (!auto && isResizeNoOp(state))) {
    return { ...set, ...withinLimit({ scaleX, scaleY: scaleX }, upstream), auto: 'height' };
  }
  return { ...set, scaleX };
}

export function setHeightPx(state: ResizeState, heightPx: number, upstream: Picture): ResizeState {
  if (upstream.height <= 0) return state;
  const scaleY = clampInt(heightPx, upstream.height) / upstream.height;
  const { auto, ...set } = state;
  if (state.lockAspect) {
    const scaleX = (state.scaleX / state.scaleY) * scaleY;
    return { ...set, ...withinLimit({ scaleX, scaleY }, upstream) };
  }
  if (auto === 'width' || (!auto && isResizeNoOp(state))) {
    return { ...set, ...withinLimit({ scaleX: scaleY, scaleY }, upstream), auto: 'width' };
  }
  return { ...set, scaleY };
}

/** Stop setting a side: it follows the other, or both go back if that one was not set either. */
export function clearSide(state: ResizeState, side: 'width' | 'height'): ResizeState {
  const { auto, ...set } = state;
  const other = side === 'width' ? 'height' : 'width';
  if (auto === side) return state;
  if (auto === other || isResizeNoOp(state)) return { ...set, scaleX: 1, scaleY: 1 };
  const scale = side === 'width' ? state.scaleY : state.scaleX;
  return { ...set, scaleX: scale, scaleY: scale, auto: side };
}

/** Uniform percentage change; always touches both axes regardless of `lockAspect`. */
export function setPercent(state: ResizeState, percent: number, upstream: Picture): ResizeState {
  const scale = clampScaleForPercent(percent / 100);
  return { ...state, ...withinLimit({ scaleX: scale, scaleY: scale }, upstream) };
}

export function setLockAspect(state: ResizeState, locked: boolean): ResizeState {
  return state.lockAspect === locked ? state : { ...state, lockAspect: locked };
}

/** Percent display value; when axes differ, returns the larger scale. */
export function effectivePercent(state: ResizeState): number {
  const max = Math.max(state.scaleX, state.scaleY);
  return Math.round(max * 1000) / 10;
}

/** A whole number of pixels within the limits for a side that starts at `upstream`. */
function clampInt(n: number, upstream: number): number {
  if (!Number.isFinite(n)) return MIN_DIMENSION;
  return Math.max(MIN_DIMENSION, Math.min(Math.trunc(maxSide(upstream)), Math.round(n)));
}

function clampScaleForPercent(scale: number): number {
  if (!Number.isFinite(scale) || scale <= 0) return 0.01;
  return Math.max(0.01, Math.min(scale, MAX_DIMENSION));
}
