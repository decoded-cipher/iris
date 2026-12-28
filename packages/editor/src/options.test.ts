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

const tools = ({ element }: EditorInstance) =>
  [...element.querySelectorAll<HTMLElement>('[role="tab"]')].map((tab) => tab.dataset.utilityId);
const firstOpen = ({ element }: EditorInstance) =>
  element.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.dataset.utilityId;

beforeEach(() => localStorage.clear());
afterEach(() => {
  for (const editor of editors) editor.destroy();
  editors = [];
  vi.unstubAllGlobals();
});

describe('tools', () => {
  const stamp = {
    id: 'stamp',
    label: 'Stamp',
    icon: '<svg></svg>',
    state: {},
    open: () => {},
    paint: () => {},
  };

  it('shows them in the order given, once each, and opens the first', () => {
    const editor = open({
      tools: ['resize', 'stamp', 'crop', 'resize', 'nothing'],
      customTools: [stamp],
    });
    expect(tools(editor)).toEqual(['resize', 'stamp', 'crop']);
    expect(firstOpen(editor)).toBe('resize');
  });

  it('shows all of them when none is known', () => {
    const editor = open({ tools: ['nothing'], customTools: [stamp] });
    expect(tools(editor)).toHaveLength(10);
    expect(tools(editor).at(-1)).toBe('stamp');
    expect(firstOpen(editor)).toBe('crop');
  });
});

describe('tool', () => {
  it.each([
    ['rotate', ['filter', 'crop'], 'crop'],
    ['flip', ['filter', 'resize'], 'filter'],
    ['resize', ['filter', 'resize'], 'resize'],
  ])('opens %s of %j on %s', (tool, shown, screen) => {
    expect(firstOpen(open({ tool, tools: shown }))).toBe(screen);
  });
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
