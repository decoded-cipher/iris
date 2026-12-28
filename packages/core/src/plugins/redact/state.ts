/**
 * Redact state and mutators. Mirrors the annotate plugin's vocabulary
 * (id + kind, monotonic mint, replace/delete) so the selection layer
 * can be reused.
 */

/** `pixelate`, `blur`, or `solid` (flat fill). */
export type RedactMode = 'pixelate' | 'blur' | 'solid';

export const REDACT_MODES: readonly RedactMode[] = ['pixelate', 'blur', 'solid'];

export interface RedactRegion {
  /** Stable per-session id; survives undo/redo. */
  readonly id: string;
  /** Image-space rectangle. May be temporarily negative-extent mid-drag. */
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  /** Degrees clockwise about its middle. */
  readonly rotation?: number;
  readonly mode: RedactMode;
  /** Used only when `mode === 'solid'`. CSS hex string. */
  readonly color: string;
}

export interface RedactState {
  readonly regions: ReadonlyArray<RedactRegion>;
  /** Monotonic id source for new regions. Never decreases. */
  readonly nextRegionNumber: number;
  /** The currently-selected region id, or `null` when none. */
  readonly selectedId: string | null;
  /** The mode new regions are created with. Persists across selections. */
  readonly currentMode: RedactMode;
  /** Default fill colour for the `solid` mode. */
  readonly currentColor: string;
  /** Image-space dimensions of the picture the tool shows. */
  readonly imageSize: { readonly width: number; readonly height: number };
}

export const DEFAULT_REDACT_COLOR = '#000000';
export const DEFAULT_REDACT_MODE: RedactMode = 'pixelate';

export interface InitialRedactStateInput {
  readonly imageSize: { readonly width: number; readonly height: number };
}

export function initialRedactState(input: InitialRedactStateInput): RedactState {
  return {
    regions: [],
    nextRegionNumber: 1,
    selectedId: null,
    currentMode: DEFAULT_REDACT_MODE,
    currentColor: DEFAULT_REDACT_COLOR,
    imageSize: input.imageSize,
  };
}

/** Allocate a new region id; caller threads `nextRegionNumber` back into state. */
export function mintRegionId(state: RedactState): {
  id: string;
  nextRegionNumber: number;
} {
  return {
    id: `r_${state.nextRegionNumber.toString(36)}`,
    nextRegionNumber: state.nextRegionNumber + 1,
  };
}

export function addRegion(state: RedactState, region: RedactRegion): RedactState {
  return {
    ...state,
    regions: [...state.regions, region],
    selectedId: region.id,
  };
}

/** Add a copy a little to the side and select it. */
export function duplicateRegion(state: RedactState, id: string, offset: number): RedactState {
  const region = findRegion(state, id);
  if (!region) return state;
  const { id: copyId, nextRegionNumber } = mintRegionId(state);
  const copy = { ...region, id: copyId, x: region.x + offset, y: region.y + offset };
  return { ...addRegion(state, copy), nextRegionNumber };
}

export function replaceRegion(state: RedactState, region: RedactRegion): RedactState {
  let changed = false;
  const next = state.regions.map((existing) => {
    if (existing.id !== region.id) return existing;
    changed = true;
    return region;
  });
  if (!changed) return state;
  return { ...state, regions: next };
}

export function deleteRegion(state: RedactState, id: string): RedactState {
  const next = state.regions.filter((region) => region.id !== id);
  if (next.length === state.regions.length) return state;
  return {
    ...state,
    regions: next,
    selectedId: state.selectedId === id ? null : state.selectedId,
  };
}

export function selectRegion(state: RedactState, id: string | null): RedactState {
  if (state.selectedId === id) return state;
  return { ...state, selectedId: id };
}

export function setCurrentMode(state: RedactState, mode: RedactMode): RedactState {
  if (state.currentMode === mode) return state;
  return { ...state, currentMode: mode };
}

export function setCurrentColor(state: RedactState, color: string): RedactState {
  if (state.currentColor === color) return state;
  return { ...state, currentColor: color };
}

/** Update the mode of a region; `color` is preserved across mode flips. */
export function setRegionMode(state: RedactState, id: string, mode: RedactMode): RedactState {
  const region = state.regions.find((r) => r.id === id);
  if (!region) return state;
  if (region.mode === mode) return state;
  return replaceRegion(state, { ...region, mode });
}

export function setRegionColor(state: RedactState, id: string, color: string): RedactState {
  const region = state.regions.find((r) => r.id === id);
  if (!region) return state;
  if (region.color === color) return state;
  return replaceRegion(state, { ...region, color });
}

export function findRegion(state: RedactState, id: string | null): RedactRegion | undefined {
  if (id === null) return undefined;
  return state.regions.find((r) => r.id === id);
}

export function selectedRegionOf(state: RedactState): RedactRegion | null {
  if (state.selectedId === null) return null;
  return state.regions.find((r) => r.id === state.selectedId) ?? null;
}

/** Normalise a region's rect so `width` / `height` are non-negative. */
export function normaliseRegionExtent(extent: {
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

/** Default-sized region centred on the image. Used by the keyboard "Insert" path. */
export interface CreateCenteredRegionContext {
  readonly imageSize: { readonly width: number; readonly height: number };
  readonly mode: RedactMode;
  readonly color: string;
  readonly id: string;
}

export function createCenteredRegion(ctx: CreateCenteredRegionContext): RedactRegion {
  const { imageSize, mode, color, id } = ctx;
  const shortEdge = Math.min(imageSize.width, imageSize.height);
  const size = Math.max(80, Math.round(shortEdge * 0.25));
  const cx = imageSize.width / 2;
  const cy = imageSize.height / 2;
  const x = Math.round(cx - size / 2);
  const y = Math.round(cy - size / 2);
  return {
    id,
    x,
    y,
    width: size,
    height: size,
    mode,
    color,
  };
}
