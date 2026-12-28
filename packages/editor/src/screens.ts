/** The tools that have a screen, and which of them to show. */

import type { UtilityNavEntry } from 'inovus-iris-ui';
import type { ToolId } from './tools.js';
import type { EditorOptions } from './types.js';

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

/** The screen for an id, or the first for any other, which covers rotate and flip. */
export function screenFor(id: string | undefined, screens: typeof SCREENS): ScreenId {
  return screens.find((screen) => screen.id === id)?.id ?? screens[0]?.id ?? 'crop';
}
