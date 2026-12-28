import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openEditor } from './editor.js';
import { makeStubDeps, sourceFile } from './stub-dependencies.js';
import type { EditorInstance, EditorOptions } from './types.js';

let editors: EditorInstance[] = [];

function open(options: Partial<EditorOptions> = {}, dependencies = makeStubDeps()): EditorInstance {
  const editor = openEditor({ src: sourceFile, ...options }, dependencies);
  editors.push(editor);
  return editor;
}

beforeEach(() => localStorage.clear());
afterEach(() => {
  for (const editor of editors) editor.destroy();
  editors = [];
  vi.unstubAllGlobals();
});

describe('theme', () => {
  it('follows the system, until the editor closes', () => {
    const system = Object.assign(new EventTarget(), { matches: false });
    vi.stubGlobal('matchMedia', () => system);
    const editor = open({ theme: 'auto' });
    expect(editor.element.dataset.theme).toBe('dark');
    system.matches = true;
    system.dispatchEvent(new Event('change'));
    expect(editor.element.dataset.theme).toBe('light');
    editor.destroy();
    system.matches = false;
    system.dispatchEvent(new Event('change'));
    expect(editor.element.dataset.theme).toBe('light');
  });
});
