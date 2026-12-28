/** The tools that have a screen, and which of them to show. */

import type { CustomId } from 'iris-editor-core';
import type { CustomPlugin, UtilityNavEntry } from 'iris-editor-ui';
import type { HiddenId, ToolId } from './tools.js';
import type { EditorOptions } from './types.js';

/** Tools with a screen of their own. */
export type ScreenId = Exclude<ToolId, HiddenId> | CustomId;

export type Screen = UtilityNavEntry & { readonly id: ScreenId };

const SCREENS: readonly Screen[] = [
  { id: 'crop', label: 'Crop', icon: 'crop' },
  { id: 'finetune', label: 'Finetune', icon: 'finetune' },
  { id: 'filter', label: 'Filter', icon: 'filter' },
  { id: 'annotate', label: 'Annotate', icon: 'annotate' },
  { id: 'sticker', label: 'Sticker', icon: 'sticker' },
  { id: 'fill', label: 'Fill', icon: 'fill' },
  { id: 'redact', label: 'Redact', icon: 'redact' },
  { id: 'frame', label: 'Frame', icon: 'frame' },
  { id: 'resize', label: 'Resize', icon: 'resize' },
];

/**
 * The screens a page asks for by `tools`, in our order and then its own tools; all of them
 * unless one is known.
 */
export function readScreens(
  { tools }: EditorOptions,
  custom: readonly CustomPlugin[],
): readonly Screen[] {
  const all = [
    ...SCREENS,
    ...custom.map(({ id, label, icon }): Screen => ({ id, label, icon: { svg: icon } })),
  ];
  const asked = Array.isArray(tools) ? all.filter(({ id }) => tools.includes(id)) : [];
  return asked.length > 0 ? asked : all;
}

/** The screen for an id, or the first for any other, which covers rotate and flip. */
export function screenFor(id: string | undefined, screens: readonly Screen[]): ScreenId {
  return screens.find((screen) => screen.id === id)?.id ?? screens[0]?.id ?? 'crop';
}
