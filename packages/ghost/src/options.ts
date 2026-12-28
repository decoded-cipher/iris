/** Reads what the editor needs from the options Ghost passes. */

import type { FramePresetId } from 'inovus-iris-core';
import type { UtilityNavEntry } from 'inovus-iris-ui';
import type { EditorOptions, FrameOption } from './contract.js';
import type { ToolId } from './tools.js';

/** Tools with a screen of their own. Rotate and flip are edited on the Crop screen. */
export type ScreenId = Exclude<ToolId, 'rotate' | 'flip'>;

export const SCREENS: readonly (UtilityNavEntry & { readonly id: ScreenId })[] = [
  { id: 'crop', label: 'Crop', icon: 'crop' },
  { id: 'filter', label: 'Filter', icon: 'filter' },
  { id: 'finetune', label: 'Finetune', icon: 'finetune' },
  { id: 'redact', label: 'Redact', icon: 'redact' },
  { id: 'annotate', label: 'Annotate', icon: 'annotate' },
  { id: 'frame', label: 'Frame', icon: 'frame' },
  { id: 'fill', label: 'Fill', icon: 'fill' },
  { id: 'sticker', label: 'Sticker', icon: 'sticker' },
  { id: 'resize', label: 'Resize', icon: 'resize' },
];

/** The screens a host asks for by `tools`, in our order; all of them unless one is known. */
export function readScreens({ tools }: EditorOptions): typeof SCREENS {
  const asked = Array.isArray(tools) ? SCREENS.filter(({ id }) => tools.includes(id)) : [];
  return asked.length > 0 ? asked : SCREENS;
}

/** The screen for an id, or the first for any other, which covers rotate, flip and trim. */
export function screenFor(id: unknown, screens: typeof SCREENS): ScreenId {
  return screens.find((screen) => screen.id === id)?.id ?? screens[0]?.id ?? 'crop';
}

export function readExportLabel({ locale }: EditorOptions): string {
  const label = locale?.labelButtonExport;
  return typeof label === 'string' && label.length > 0 ? label : 'Save and close';
}

export function readFrameLabels(
  options: EditorOptions,
): Partial<Record<FramePresetId, string>> | undefined {
  const { frameOptions } = options;
  if (!Array.isArray(frameOptions)) return undefined;
  const locale = (options.locale ?? {}) as Record<string, string>;
  const labels: Partial<Record<FramePresetId, string>> = {};
  for (const entry of frameOptions as ReadonlyArray<FrameOption>) {
    if (!Array.isArray(entry)) continue;
    const [style = 'none', labelFor] = entry;
    try {
      const label = labelFor(locale);
      if (typeof label === 'string' && label.length > 0) labels[style] = label;
    } catch {
      // Its own text is missing: keep the default label.
    }
  }
  return Object.keys(labels).length === 0 ? undefined : labels;
}
