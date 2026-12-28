/**
 * Manifest of every keyboard shortcut. The cheatsheet UI reads this list.
 * This is a manifest, not a registry — handlers live with the features that own them.
 */

import type { SHORTCUT_TEXT } from './cheatsheet/text.js';

type Word = keyof typeof SHORTCUT_TEXT.english;

export type KeyboardShortcutContext = 'editor' | 'annotate' | 'sticker' | 'redact' | 'text';

export interface KeyboardShortcut {
  /** Pressed together: words of `SHORTCUT_TEXT`, or the character on the key. */
  readonly keys: ReadonlyArray<Word | '?' | 'Z' | 'Y' | 'A' | 'D'>;
  readonly action: Word;
  readonly context: KeyboardShortcutContext;
}

export const KEYBOARD_SHORTCUTS: ReadonlyArray<KeyboardShortcut> = [
  {
    keys: ['?'],
    action: 'showShortcuts',
    context: 'editor',
  },
  {
    keys: ['esc'],
    action: 'leave',
    context: 'editor',
  },
  {
    keys: ['ctrl', 'Z'],
    action: 'undo',
    context: 'editor',
  },
  {
    keys: ['ctrl', 'shift', 'Z'],
    action: 'redo',
    context: 'editor',
  },
  {
    keys: ['ctrl', 'Y'],
    action: 'redo',
    context: 'editor',
  },
  {
    keys: ['tab'],
    action: 'next',
    context: 'editor',
  },
  {
    keys: ['shift', 'tab'],
    action: 'previous',
    context: 'editor',
  },

  {
    keys: ['shift', 'click'],
    action: 'selectDrawings',
    context: 'annotate',
  },
  {
    keys: ['ctrl', 'A'],
    action: 'selectAllDrawings',
    context: 'annotate',
  },
  {
    keys: ['del'],
    action: 'deleteDrawing',
    context: 'annotate',
  },
  {
    keys: ['ctrl', 'D'],
    action: 'copyDrawing',
    context: 'annotate',
  },
  {
    keys: ['enter'],
    action: 'finishPath',
    context: 'annotate',
  },
  {
    keys: ['arrows'],
    action: 'moveDrawing',
    context: 'annotate',
  },
  {
    keys: ['shift', 'arrows'],
    action: 'moveDrawingFar',
    context: 'annotate',
  },
  {
    keys: ['shift', 'whileDrawing'],
    action: 'keepShape',
    context: 'annotate',
  },

  {
    keys: ['shift', 'click'],
    action: 'selectDrawings',
    context: 'sticker',
  },
  {
    keys: ['ctrl', 'A'],
    action: 'selectAllDrawings',
    context: 'sticker',
  },
  {
    keys: ['del'],
    action: 'deleteSticker',
    context: 'sticker',
  },
  {
    keys: ['ctrl', 'D'],
    action: 'copySticker',
    context: 'sticker',
  },
  {
    keys: ['arrows'],
    action: 'moveSticker',
    context: 'sticker',
  },
  {
    keys: ['shift', 'arrows'],
    action: 'moveStickerFar',
    context: 'sticker',
  },
  {
    keys: ['shift', 'whileRotating'],
    action: 'evenSteps',
    context: 'sticker',
  },

  {
    keys: ['del'],
    action: 'deleteArea',
    context: 'redact',
  },
  {
    keys: ['arrows'],
    action: 'moveArea',
    context: 'redact',
  },
  {
    keys: ['shift', 'arrows'],
    action: 'moveAreaFar',
    context: 'redact',
  },

  {
    keys: ['enter'],
    action: 'finishText',
    context: 'text',
  },
  {
    keys: ['shift', 'enter'],
    action: 'newLine',
    context: 'text',
  },
  {
    keys: ['esc'],
    action: 'discardText',
    context: 'text',
  },
];
