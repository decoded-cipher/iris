/** Every word of the editor in English: what a translation starts from. */

import { SHORTCUT_TEXT } from './cheatsheet/text.js';
import { COLOR_NAMES, CONTROL_TEXT, SELECTION_TEXT } from './dom/text.js';
import { ERROR_TEXT } from './errors.js';
import { ANNOTATE_TEXT } from './plugins/annotate/text.js';
import { CROP_TEXT } from './plugins/crop/text.js';
import { FILL_TEXT } from './plugins/fill/text.js';
import { FILTER_TEXT } from './plugins/filter/text.js';
import { FINETUNE_TEXT } from './plugins/finetune/text.js';
import { FRAME_TEXT } from './plugins/frame/text.js';
import { REDACT_TEXT } from './plugins/redact/text.js';
import { RESIZE_TEXT } from './plugins/resize/text.js';
import { EMOJI_TEXT } from './plugins/sticker/emoji-text.js';
import { STICKER_TEXT } from './plugins/sticker/text.js';
import { SETTINGS_TEXT } from './settings/text.js';
import { EDITOR_TEXT, TOOL_NAMES } from './text.js';

export const ENGLISH = {
  editor: EDITOR_TEXT.english,
  tools: TOOL_NAMES.english,
  settings: SETTINGS_TEXT.english,
  shortcuts: SHORTCUT_TEXT.english,
  errors: ERROR_TEXT.english,
  controls: CONTROL_TEXT.english,
  colors: COLOR_NAMES.english,
  selection: SELECTION_TEXT.english,
  crop: CROP_TEXT.english,
  finetune: FINETUNE_TEXT.english,
  filter: FILTER_TEXT.english,
  annotate: ANNOTATE_TEXT.english,
  sticker: STICKER_TEXT.english,
  emoji: EMOJI_TEXT.english,
  fill: FILL_TEXT.english,
  redact: REDACT_TEXT.english,
  frame: FRAME_TEXT.english,
  resize: RESIZE_TEXT.english,
};

/** The words to use instead of the English ones. What is left out stays English. */
export type EditorText = {
  readonly [G in keyof typeof ENGLISH]?: Partial<Readonly<(typeof ENGLISH)[G]>>;
};
