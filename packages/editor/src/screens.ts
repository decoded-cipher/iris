/** The tools that have a screen, and which of them to show. */

import type { CustomId } from 'iris-editor-core';
import { type CustomPlugin, type Kit, TOOL_NAMES, type UtilityNavEntry } from 'iris-editor-ui';
import type { HiddenId, ToolId } from './tools.js';
import type { EditorOptions } from './types.js';

/** Tools with a screen of their own. */
export type ScreenId = Exclude<ToolId, HiddenId> | CustomId;

export type Screen = UtilityNavEntry & { readonly id: ScreenId };

/** Each has an icon of the same name. */
const SCREENS = [
  'crop',
  'finetune',
  'filter',
  'annotate',
  'sticker',
  'fill',
  'redact',
  'frame',
  'resize',
] as const satisfies readonly ScreenId[];

/** The screens in the order a page gives in `tools`; all of them if it names none we know. */
export function readScreens(
  { tools, kit }: Pick<EditorOptions, 'tools'> & { readonly kit: Kit },
  custom: readonly CustomPlugin[],
): readonly Screen[] {
  const names = kit.text(TOOL_NAMES);
  const all: readonly Screen[] = [
    ...SCREENS.map((id) => ({ id, label: names[id], icon: id })),
    ...custom.map(({ id, label, icon }): Screen => ({ id, label, icon: { svg: icon } })),
  ];
  const ids = new Set(Array.isArray(tools) ? tools : []);
  const asked = [...ids].flatMap((id) => all.find((screen) => screen.id === id) ?? []);
  return asked.length > 0 ? asked : all;
}

/** The screen for an id: Crop for rotate and flip, which are in it, and the first for any other. */
export function screenFor(id: string | undefined, screens: readonly Screen[]): ScreenId {
  const wanted = id === 'rotate' || id === 'flip' ? 'crop' : id;
  return screens.find((screen) => screen.id === wanted)?.id ?? screens[0]?.id ?? 'crop';
}
