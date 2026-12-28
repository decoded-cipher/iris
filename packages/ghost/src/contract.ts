/**
 * Type definitions for the Ghost integration contract.
 *
 * Source of truth is the Ghost Ember admin (`koenig-image-editor.js:171-225`),
 * the Koenig hook (`usePinturaEditor.js:79-134`) and the React admin hook
 * (`apps/admin/src/hooks/use-pintura-editor.ts:116-151`), which is the only
 * host that tears the editor down itself. See `docs/ghost-contract.md` for
 * every key, the line in Ghost where it's passed, and what Ghost expects it to
 * do.
 */

import type { CropPreset, CropPresetFilter, FramePresetId } from 'inovus-iris-core';

export type LocaleCallback = (locale: Record<string, string>) => string;
export type FrameStyle = Exclude<FramePresetId, 'none'>;
export type FrameOption = readonly [FrameStyle | undefined, LocaleCallback];

export interface GhostOptions {
  /** Always a URL string when called from Ghost. */
  src: string | Blob | File;
  enableTransparencyGrid?: boolean;
  util?: string;
  utils?: readonly string[];
  frameOptions?: readonly FrameOption[];
  cropSelectPresetFilter?: CropPresetFilter;
  cropSelectPresetOptions?: readonly CropPreset[];
  locale?: Partial<Record<string, string>>;
  /** Synchronous veto for close requests. Returning false keeps the editor open. */
  willClose?: () => boolean;
  /** Set by Koenig + admin-x-settings, not by the Ember admin. */
  previewPad?: boolean;
  /** Permit unknown keys; we don't crash on extras. */
  [key: string]: unknown;
}
