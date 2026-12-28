/** Cheatsheet modal — renders `KEYBOARD_SHORTCUTS` grouped by context. Opened via `?`. */

import { openNestedModal } from '../dom/nested-modal.js';
import {
  KEYBOARD_SHORTCUTS,
  type KeyboardShortcut,
  type KeyboardShortcutContext,
} from '../keyboard-shortcuts.js';
import type { Kit } from '../kit.js';
import { TOOL_NAMES } from '../text.js';
import { SHORTCUT_TEXT } from './text.js';

export interface OpenCheatsheetOptions {
  readonly kit: Kit;
  readonly host: HTMLElement;
  onClose(): void;
}

export interface CheatsheetHandle {
  close(): void;
}

const CONTEXT_ORDER: ReadonlyArray<KeyboardShortcutContext> = [
  'editor',
  'annotate',
  'sticker',
  'redact',
  'text',
];

export function openCheatsheet(options: OpenCheatsheetOptions): CheatsheetHandle {
  const { kit } = options;
  const text = kit.text(SHORTCUT_TEXT);
  const tools = kit.text(TOOL_NAMES);
  const titles: Record<KeyboardShortcutContext, string> = {
    editor: text.editor,
    annotate: tools.annotate,
    sticker: tools.sticker,
    redact: tools.redact,
    text: text.whileTyping,
  };
  const body = document.createElement('div');
  body.className = 'iris-cheatsheet-body';

  for (const context of CONTEXT_ORDER) {
    const entries = KEYBOARD_SHORTCUTS.filter((s) => s.context === context);
    if (entries.length === 0) continue;
    body.appendChild(buildSection(titles[context], entries, text));
  }

  const handle = openNestedModal({
    kit,
    host: options.host,
    title: text.title,
    body,
    variant: 'iris-cheatsheet-modal',
    showCloseButton: true,
    onClose: options.onClose,
  });

  return {
    close: () => handle.close(),
  };
}

function buildSection(
  title: string,
  entries: ReadonlyArray<KeyboardShortcut>,
  text: typeof SHORTCUT_TEXT.english,
): HTMLElement {
  const section = document.createElement('section');
  section.className = 'iris-cheatsheet-section';

  const heading = document.createElement('h4');
  heading.className = 'iris-cheatsheet-heading';
  heading.textContent = title;
  section.appendChild(heading);

  const list = document.createElement('dl');
  list.className = 'iris-cheatsheet-list';

  for (const shortcut of entries) {
    const dt = document.createElement('dt');
    dt.className = 'iris-cheatsheet-keys';
    shortcut.keys.forEach((token, index) => {
      if (index > 0) {
        const plus = document.createElement('span');
        plus.className = 'iris-cheatsheet-plus';
        plus.setAttribute('aria-hidden', 'true');
        plus.textContent = '+';
        dt.appendChild(plus);
      }
      const kbd = document.createElement('kbd');
      kbd.className = 'iris-cheatsheet-kbd';
      kbd.textContent = token in text ? text[token as keyof typeof text] : token;
      dt.appendChild(kbd);
    });

    const dd = document.createElement('dd');
    dd.className = 'iris-cheatsheet-description';
    dd.textContent = text[shortcut.action];

    list.appendChild(dt);
    list.appendChild(dd);
  }

  section.appendChild(list);
  return section;
}
