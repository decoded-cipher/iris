import { describe, expect, it } from 'vitest';
import { KEYBOARD_SHORTCUTS, type KeyboardShortcutContext } from './keyboard-shortcuts.js';

describe('KEYBOARD_SHORTCUTS', () => {
  it('lists the five contexts the cheatsheet groups by', () => {
    const seen = new Set<KeyboardShortcutContext>();
    for (const shortcut of KEYBOARD_SHORTCUTS) seen.add(shortcut.context);
    expect(seen).toEqual(new Set(['editor', 'annotate', 'sticker', 'redact', 'text']));
  });

  it('includes the discoverability shortcut (? opens cheatsheet)', () => {
    const found = KEYBOARD_SHORTCUTS.find(
      (s) => s.context === 'editor' && s.keys.length === 1 && s.keys[0] === '?',
    );
    expect(found).toBeTruthy();
  });

  it('lists undo and redo on the editor with Ctrl modifier', () => {
    const undo = KEYBOARD_SHORTCUTS.find(
      (s) => s.context === 'editor' && s.keys.includes('Z') && !s.keys.includes('shift'),
    );
    const redoShift = KEYBOARD_SHORTCUTS.find(
      (s) => s.context === 'editor' && s.keys.includes('Z') && s.keys.includes('shift'),
    );
    expect(undo?.keys[0]).toBe('ctrl');
    expect(redoShift?.keys[0]).toBe('ctrl');
  });
});
