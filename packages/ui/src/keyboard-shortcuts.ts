/**
 * Manifest of every keyboard shortcut. The cheatsheet UI reads this list.
 * This is a manifest, not a registry — handlers live with the features that own them.
 * "Ctrl" stands in for Ctrl/Cmd: handlers check `ctrlKey || metaKey`, so one label covers both.
 */

export type KeyboardShortcutContext = 'editor' | 'annotate' | 'sticker' | 'redact' | 'text';

export interface KeyboardShortcut {
  /** Tokens rendered as `<kbd>` pills joined by " + ". Use platform-neutral spelling ("Ctrl", "Esc", "Arrow keys"). */
  readonly keys: ReadonlyArray<string>;
  readonly description: string;
  readonly context: KeyboardShortcutContext;
}

export const KEYBOARD_SHORTCUTS: ReadonlyArray<KeyboardShortcut> = [
  {
    keys: ['?'],
    description: 'Show keyboard shortcuts',
    context: 'editor',
  },
  {
    keys: ['Esc'],
    description: 'Clear the selection, or close the editor',
    context: 'editor',
  },
  {
    keys: ['Ctrl', 'Z'],
    description: 'Undo',
    context: 'editor',
  },
  {
    keys: ['Ctrl', 'Shift', 'Z'],
    description: 'Redo',
    context: 'editor',
  },
  {
    keys: ['Ctrl', 'Y'],
    description: 'Redo',
    context: 'editor',
  },
  {
    keys: ['Tab'],
    description: 'Go to the next control',
    context: 'editor',
  },
  {
    keys: ['Shift', 'Tab'],
    description: 'Go to the previous control',
    context: 'editor',
  },

  {
    keys: ['Delete'],
    description: 'Delete the drawing',
    context: 'annotate',
  },
  {
    keys: ['Ctrl', 'D'],
    description: 'Copy the drawing',
    context: 'annotate',
  },
  {
    keys: ['Enter'],
    description: 'Finish the path being drawn',
    context: 'annotate',
  },
  {
    keys: ['Arrow keys'],
    description: 'Move the drawing a little',
    context: 'annotate',
  },
  {
    keys: ['Shift', 'Arrow keys'],
    description: 'Move the drawing further',
    context: 'annotate',
  },
  {
    keys: ['Shift', 'while drawing'],
    description: 'Keep it a square, circle or straight line',
    context: 'annotate',
  },

  {
    keys: ['Delete'],
    description: 'Delete the sticker',
    context: 'sticker',
  },
  {
    keys: ['Ctrl', 'D'],
    description: 'Copy the sticker',
    context: 'sticker',
  },
  {
    keys: ['Arrow keys'],
    description: 'Move the sticker a little',
    context: 'sticker',
  },
  {
    keys: ['Shift', 'Arrow keys'],
    description: 'Move the sticker further',
    context: 'sticker',
  },
  {
    keys: ['Shift', 'while rotating'],
    description: 'Turn in even steps',
    context: 'sticker',
  },

  {
    keys: ['Delete'],
    description: 'Delete the hidden area',
    context: 'redact',
  },
  {
    keys: ['Arrow keys'],
    description: 'Move the hidden area a little',
    context: 'redact',
  },
  {
    keys: ['Shift', 'Arrow keys'],
    description: 'Move the hidden area further',
    context: 'redact',
  },

  {
    keys: ['Enter'],
    description: 'Finish the text',
    context: 'text',
  },
  {
    keys: ['Shift', 'Enter'],
    description: 'Start a new line',
    context: 'text',
  },
  {
    keys: ['Esc'],
    description: 'Discard the changes to the text',
    context: 'text',
  },
];

export const KEYBOARD_SHORTCUT_CONTEXT_LABELS: Readonly<Record<KeyboardShortcutContext, string>> = {
  editor: 'Editor',
  annotate: 'Annotate',
  sticker: 'Sticker',
  redact: 'Redact',
  text: 'While typing',
};
