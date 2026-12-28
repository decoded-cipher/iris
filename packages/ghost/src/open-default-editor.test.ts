/* @vitest-environment jsdom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FrameOption, GhostOptions } from './contract.js';
import { openDefaultEditor, toEditorOptions } from './open-default-editor.js';

const src = 'https://example.com/blog/content/images/photo.jpg?v=1';

const frameOptions: readonly FrameOption[] = [
  [undefined, (locale) => locale.labelNone as string],
  ['solidSharp', () => 'Mat'],
  ['hook', () => ''],
  [
    'polaroid',
    () => {
      throw new Error('no text');
    },
  ],
];

/** What Ghost passes (docs/ghost-contract.md). */
const ghostOptions: GhostOptions = {
  src,
  enableTransparencyGrid: true,
  util: 'crop',
  utils: ['crop', 'filter', 'finetune', 'redact', 'annotate', 'trim', 'frame', 'resize'],
  frameOptions,
  cropSelectPresetFilter: 'landscape',
  cropSelectPresetOptions: [
    [undefined, 'Custom'],
    [1, 'Square'],
  ],
  locale: { labelButtonExport: 'Save and close', labelNone: 'None' },
  previewPad: true,
  somethingGhostMightAddLater: 'hello',
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('openDefaultEditor', () => {
  it('carries the names Ghost looks for, and closes when Ghost says so', () => {
    // The picture never arrives; only the editor around it matters here.
    vi.stubGlobal('fetch', () => new Promise(() => {}));
    let mayClose = false;
    const editor = openDefaultEditor({ ...ghostOptions, willClose: () => mayClose });
    const onDestroy = vi.fn();
    editor.on('destroy', onDestroy);
    expect(document.querySelector('.pintura-editor')).toBe(editor.element);
    const close = document.querySelector<HTMLButtonElement>('.PinturaModal button[title="Close"]');
    close?.click();
    expect(document.querySelector('.pintura-editor')).not.toBeNull();
    mayClose = true;
    close?.click();
    expect(document.querySelector('.pintura-editor')).toBeNull();
    expect(onDestroy).toHaveBeenCalledOnce();
    expect(() => editor.destroy()).not.toThrow();
  });
});

describe('toEditorOptions', () => {
  it("turns Ghost's options into the editor's", () => {
    expect(toEditorOptions(ghostOptions)).toEqual({
      src,
      tool: 'crop',
      cropPresets: ghostOptions.cropSelectPresetOptions,
      cropPresetFilter: 'landscape',
      // An empty name and one that fails keep the editor's own.
      frameLabels: { none: 'None', solidSharp: 'Mat' },
      saveLabel: 'Save and close',
      storageScope: 'https://example.com/blog',
      willClose: undefined,
    });
  });

  it('needs only a picture', () => {
    const options = toEditorOptions({ src });
    expect(options).toMatchObject({ src, storageScope: 'https://example.com/blog' });
    expect(options.frameLabels).toBeUndefined();
    expect(options.saveLabel).toBeUndefined();
  });
});
