/**
 * Preferences kept in `localStorage`, one set per site: how pictures are saved,
 * and the last drawing colour and line width. Edits are never carried over from
 * one picture to the next.
 */

import type { OutputMimeChoice } from 'inovus-iris-core';

export interface IrisPreferences {
  readonly outputMimeChoice: OutputMimeChoice;
  readonly outputQuality: number;
  /**
   * Whether to strip EXIF / GPS / camera metadata on save. Stored
   * alongside the output format so the user's privacy choice
   * survives across sessions like the format and quality do.
   */
  readonly outputStripMetadata: boolean;
  readonly rememberAnnotationStyle: boolean;
  readonly lastAnnotationColor: string;
  /** In drawing units (see `drawingUnit`), so it suits a photo of any size. */
  readonly lastAnnotationStrokeWidth: number;
  /** Unset until the person chooses, so the host's choice shows. */
  readonly glassBackground?: boolean | undefined;
}

export const DEFAULT_PREFERENCES: IrisPreferences = {
  outputMimeChoice: 'auto',
  outputQuality: 0.85,
  outputStripMetadata: true,
  rememberAnnotationStyle: true,
  lastAnnotationColor: '#ff3b30',
  lastAnnotationStrokeWidth: 4,
};

/**
 * Schema version baked into the storage key. Bumped if the shape
 * changes incompatibly — older saved payloads then fail their JSON
 * parse and fall back to defaults rather than producing an
 * ambiguous mix of fields.
 */
const STORAGE_KEY_PREFIX = 'iris:prefs:v1';

/**
 * Derive a stable per-site scope identifier from the `src` option
 * Ghost passes. Used as the suffix on the `localStorage` key so two
 * Ghost installs on the same origin (rare but possible, e.g. a host
 * serving `/site-a/` and `/site-b/` Ghost instances) get separate
 * preferences.
 *
 * Strategy:
 *   - URL `src`: use `origin + the leading path up to (and excluding)
 *     `/content/`. Ghost serves images at `<origin>/content/images/...`,
 *     so the prefix uniquely identifies a Ghost root.
 *   - Blob/File `src` (test environments, future direct-feed
 *     scenarios): fall back to `window.location.origin`.
 *   - Anything else falls to `'default'` so the read still succeeds.
 */
export function getSiteScope(srcOption: unknown): string {
  if (typeof srcOption === 'string') {
    try {
      const url = new URL(srcOption);
      const path = url.pathname;
      const contentIdx = path.indexOf('/content/');
      const root = contentIdx === -1 ? '' : path.slice(0, contentIdx);
      return `${url.origin}${root}`;
    } catch {
      // Fall through.
    }
  }
  if (typeof window !== 'undefined') {
    return window.location.origin;
  }
  return 'default';
}

function storageKey(siteScope: string): string {
  return `${STORAGE_KEY_PREFIX}:${siteScope}`;
}

/**
 * Load preferences for `siteScope`. Missing keys fill from defaults
 * (sparse merge) so a partial historical payload doesn't break the
 * editor. Any read error (no storage, quota, parse failure) returns
 * the defaults — preferences are best-effort.
 */
export function loadPreferences(siteScope: string): IrisPreferences {
  try {
    if (typeof localStorage === 'undefined') return DEFAULT_PREFERENCES;
    const raw = localStorage.getItem(storageKey(siteScope));
    if (!raw) return DEFAULT_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<IrisPreferences>;
    return mergeWithDefaults(parsed);
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

/**
 * Save preferences for `siteScope`. Writes are best-effort: quota
 * errors and missing storage are swallowed so a failed save never
 * crashes the editor. Validation happens here too — any non-finite
 * or out-of-range value is replaced with the default before write.
 */
export function savePreferences(siteScope: string, prefs: IrisPreferences): void {
  try {
    if (typeof localStorage === 'undefined') return;
    const sanitised = mergeWithDefaults(prefs);
    localStorage.setItem(storageKey(siteScope), JSON.stringify(sanitised));
  } catch {
    // Quota exceeded, storage disabled, etc. Best-effort: ignore.
  }
}

function mergeWithDefaults(partial: Partial<IrisPreferences>): IrisPreferences {
  const outputMimeChoice = isOutputMimeChoice(partial.outputMimeChoice)
    ? partial.outputMimeChoice
    : DEFAULT_PREFERENCES.outputMimeChoice;
  const outputQuality = clampToRange(
    partial.outputQuality,
    0,
    1,
    DEFAULT_PREFERENCES.outputQuality,
  );
  const outputStripMetadata =
    typeof partial.outputStripMetadata === 'boolean'
      ? partial.outputStripMetadata
      : DEFAULT_PREFERENCES.outputStripMetadata;
  const rememberAnnotationStyle =
    typeof partial.rememberAnnotationStyle === 'boolean'
      ? partial.rememberAnnotationStyle
      : DEFAULT_PREFERENCES.rememberAnnotationStyle;
  const lastAnnotationColor =
    typeof partial.lastAnnotationColor === 'string'
      ? partial.lastAnnotationColor
      : DEFAULT_PREFERENCES.lastAnnotationColor;
  const lastAnnotationStrokeWidth = clampToRange(
    partial.lastAnnotationStrokeWidth,
    1,
    40,
    DEFAULT_PREFERENCES.lastAnnotationStrokeWidth,
  );

  return {
    outputMimeChoice,
    outputQuality,
    outputStripMetadata,
    rememberAnnotationStyle,
    lastAnnotationColor,
    lastAnnotationStrokeWidth,
    ...(typeof partial.glassBackground === 'boolean'
      ? { glassBackground: partial.glassBackground }
      : {}),
  };
}

function isOutputMimeChoice(value: unknown): value is OutputMimeChoice {
  return (
    value === 'auto' ||
    value === 'image/png' ||
    value === 'image/jpeg' ||
    value === 'image/webp' ||
    value === 'image/avif'
  );
}

function clampToRange(value: unknown, lo: number, hi: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  if (value < lo) return lo;
  if (value > hi) return hi;
  return value;
}
