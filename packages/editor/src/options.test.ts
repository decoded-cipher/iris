/** What a page changes about the editor: its words, icons, tools, theme and files. */

import type { EncodeOptions, SourceImage } from 'iris-editor-core';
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

describe('hide', () => {
  const isShown = ({ element }: EditorInstance, selector: string) =>
    element.querySelector<HTMLElement>(selector)?.hidden === false;

  it('leaves out the bar and the list of tools, and nothing by itself', () => {
    const plain = open();
    expect([isShown(plain, '.iris-top-bar'), isShown(plain, '.iris-nav-tools')]).toEqual([
      true,
      true,
    ]);
    const bare = open({ hide: ['topBar', 'toolList'], tool: 'filter' });
    expect([isShown(bare, '.iris-top-bar'), isShown(bare, '.iris-nav-tools')]).toEqual([
      false,
      false,
    ]);
    expect(firstOpen(bare)).toBe('filter');
  });
});

describe('text and icons', () => {
  it('uses the words given, each editor its own', () => {
    const one = open({ text: { editor: { save: 'Fertig' }, tools: { crop: 'Zuschneiden' } } });
    const other = open();
    const crop = ({ element }: EditorInstance) =>
      element.querySelector('[data-utility-id="crop"]')?.textContent;
    expect([crop(one), crop(other)]).toEqual(['Zuschneiden', 'Crop']);
    expect(one.element.textContent).toContain('Fertig');
    expect(one.element.textContent).toContain('Filter');
  });

  it('uses the icons given', () => {
    const { element } = open({ icons: { crop: '<svg class="mine"></svg>' } });
    expect(element.querySelector('[data-utility-id="crop"] svg.mine')).not.toBeNull();
  });

  it('refuses an icon that is no picture, before anything is on the page', () => {
    expect(() => open({ icons: { crop: 'crop.svg' } })).toThrow('“crop”');
    expect(document.querySelector('.iris-editor')).toBeNull();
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

describe('output', () => {
  function spyOnFile() {
    const made: EncodeOptions['output'][] = [];
    const dependencies = makeStubDeps({
      encodeSourceImage: async (_picture: SourceImage, { output }) => {
        made.push(output);
        return sourceFile;
      },
    });
    return { made, dependencies };
  }

  it('goes before Settings, and `export` before both', async () => {
    const { made, dependencies } = spyOnFile();
    const editor = open({ output: { format: 'image/webp', quality: 0.6 } }, dependencies);
    await editor.export();
    await editor.export({ quality: 0.3, format: undefined });
    expect(made).toEqual([
      { mimeChoice: 'image/webp', quality: 0.6, stripMetadata: true },
      { mimeChoice: 'image/webp', quality: 0.3, stripMetadata: true },
    ]);
  });

  it('is no longer asked for in Settings', () => {
    const labels = (output: EditorOptions['output']) => {
      const { element } = open({ output });
      element.querySelector<HTMLElement>('.iris-button-settings')?.click();
      return [...element.querySelectorAll('.iris-settings label')].map((row) =>
        row.querySelector('span')?.textContent?.trim(),
      );
    };
    expect(labels(undefined)).toHaveLength(4);
    expect(labels({ quality: 0.8 })).not.toContain('Quality');
    expect(labels({ format: 'image/webp' })).toEqual([
      'Quality',
      'Remember my drawing colour and width',
    ]);
    expect(labels({ format: 'image/png' })).toHaveLength(1);
    expect(labels({ format: 'image/jpeg' })).toHaveLength(3);
  });
});
