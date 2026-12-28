/**
 * Preferences kept in the browser, one set per storage scope: how pictures are saved,
 * and the last drawing colour and line width. Edits are never carried over from
 * one picture to the next.
 */

import type { OutputMimeChoice } from 'iris-editor-core';
import { type KeyValueStorage, openStorage } from './key-value.js';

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
  readonly lastLineColor: string;
  /** In drawing units (see `drawingUnit`), so it suits a photo of any size. */
  readonly lastLineWidth: number;
  /** Unset until the person chooses, so the host's choice shows. */
  readonly glassBackground?: boolean | undefined;
}

export const DEFAULT_PREFERENCES: IrisPreferences = {
  outputMimeChoice: 'auto',
  outputQuality: 0.85,
  outputStripMetadata: true,
  rememberAnnotationStyle: true,
  lastLineColor: '#ffffff',
  lastLineWidth: 10,
};

/**
 * Schema version baked into the storage key. Bumped if the shape
 * changes incompatibly — older saved payloads then fail their JSON
 * parse and fall back to defaults rather than producing an
 * ambiguous mix of fields.
 */
const STORAGE_KEY_PREFIX = 'iris:prefs:v1';

function storageKey(storageScope: string): string {
  return `${STORAGE_KEY_PREFIX}:${storageScope}`;
}

/**
 * Load preferences for `storageScope`. Missing keys fill from defaults
 * (sparse merge) so a partial historical payload doesn't break the
 * editor. Any read error (no storage, quota, parse failure) returns
 * the defaults — preferences are best-effort.
 */
export function loadPreferences(
  storageScope: string,
  storage?: KeyValueStorage | null,
): IrisPreferences {
  try {
    const raw = openStorage(storage)?.getItem(storageKey(storageScope));
    if (!raw) return DEFAULT_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<IrisPreferences>;
    return mergeWithDefaults(parsed);
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

/**
 * Save preferences for `storageScope`. Writes are best-effort: quota
 * errors and missing storage are swallowed so a failed save never
 * crashes the editor. Validation happens here too — any non-finite
 * or out-of-range value is replaced with the default before write.
 */
export function savePreferences(
  storageScope: string,
  prefs: IrisPreferences,
  storage?: KeyValueStorage | null,
): void {
  try {
    const sanitised = mergeWithDefaults(prefs);
    openStorage(storage)?.setItem(storageKey(storageScope), JSON.stringify(sanitised));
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
  const lastLineColor =
    typeof partial.lastLineColor === 'string'
      ? partial.lastLineColor
      : DEFAULT_PREFERENCES.lastLineColor;
  const lastLineWidth = clampToRange(
    partial.lastLineWidth,
    1,
    100,
    DEFAULT_PREFERENCES.lastLineWidth,
  );

  return {
    outputMimeChoice,
    outputQuality,
    outputStripMetadata,
    rememberAnnotationStyle,
    lastLineColor,
    lastLineWidth,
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
