/* @vitest-environment jsdom */

import type { EditorEvents, EventBus, RotateState, Store } from 'iris-editor-core';
import { createKit } from 'iris-editor-ui';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EditorDependencies } from './dependencies.js';
import { openEditor } from './editor.js';
import { makeStubDeps, sourceFile } from './stub-dependencies.js';
import type { EditorInstance, EditorOptions } from './types.js';

interface Opened {
  readonly editor: EditorInstance;
  /** Make an edit, as a tool does. */
  turn(): void;
  turns(): number | undefined;
}

let editors: EditorInstance[] = [];
beforeEach(() => {
  document.body.replaceChildren();
  localStorage.clear();
});
afterEach(() => {
  for (const editor of editors) editor.destroy();
  editors = [];
});

function open(
  options: Partial<EditorOptions> = {},
  dependencies: Partial<EditorDependencies> = {},
): Opened {
  let rotate: Store<RotateState> | undefined;
  let bus: EventBus<EditorEvents> | undefined;
  const base = makeStubDeps(dependencies);
  const crop = base.createCropPlugin({
    kit: createKit(),
    presets: [],
    presetFilter: undefined,
    panelHost: document.body,
    toolbarHost: document.body,
  });
  const editor = openEditor(
    { src: sourceFile, ...options },
    {
      ...base,
      createCropPlugin: () => ({
        ...crop,
        load: async () => (_host, ctx) => {
          rotate = ctx.geometry?.rotate;
          bus = ctx.bus;
          return { destroy: () => {} };
        },
      }),
    },
  );
  editors.push(editor);
  return {
    editor,
    turn() {
      rotate?.set({ quarterTurns: 1 });
      bus?.emit('commit', { utility: 'crop' });
    },
    turns: () => rotate?.get().quarterTurns,
  };
}

const loaded = (editor: EditorInstance): Promise<unknown> =>
  new Promise((resolve) => editor.on('load', resolve));
const named = (name: string): File => new File(['x'], name, { type: 'image/png' });
const closeButton = (): HTMLButtonElement | null => document.querySelector('.iris-button-close');
const isOpen = (): boolean => document.querySelector('.iris-editor') !== null;
const pressEscape = (): void => {
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
};
const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve));

describe('edits from code', () => {
  it('undoes, redoes and resets, and says what changed', async () => {
    const { editor, turn, turns } = open();
    const changes = vi.fn();
    editor.on('change', changes);
    expect(await loaded(editor)).toEqual({ width: 800, height: 600 });
    expect(editor).toMatchObject({ hasEdits: false, canUndo: false, canRedo: false });
    turn();
    expect(editor).toMatchObject({ hasEdits: true, canUndo: true, canRedo: false });
    await editor.undo();
    expect(turns()).toBe(0);
    await editor.redo();
    expect(turns()).toBe(1);
    await editor.reset();
    expect(turns()).toBe(0);
    expect(changes.mock.calls.map(([change]) => change)).toEqual([
      { hasEdits: true, canUndo: true, canRedo: false },
      { hasEdits: false, canUndo: false, canRedo: true },
      { hasEdits: true, canUndo: true, canRedo: false },
      { hasEdits: false, canUndo: true, canRedo: false },
    ]);
  });

  it('is quiet about looking around, and about steps there are none of', async () => {
    const { editor } = open();
    const changes = vi.fn();
    editor.on('change', changes);
    await loaded(editor);
    document.querySelector<HTMLElement>('[data-utility-id="filter"]')?.click();
    await editor.undo();
    await editor.redo();
    await editor.reset();
    expect(changes).not.toHaveBeenCalled();
  });

  it('leaves the open tool alone when there is nothing to reset', async () => {
    const { editor } = open();
    await loaded(editor);
    const status = document.querySelector('.iris-visually-hidden[role="status"]');
    await editor.reset();
    expect(status?.textContent).not.toContain('reverted');
  });

  it('lets a change listener close the editor', async () => {
    const { editor, turn } = open();
    editor.on('change', () => editor.destroy());
    await loaded(editor);
    turn();
    await editor.undo();
    expect(isOpen()).toBe(false);
  });
});

describe('export', () => {
  it('waits for the picture, and neither closes nor emits `process`', async () => {
    const encode = vi.fn(async () => named('out.png'));
    const { editor } = open({}, { encodeSourceImage: encode });
    const saved = vi.fn();
    editor.on('process', saved);
    const file = await editor.export({ format: 'image/webp', quality: 0.4 });
    expect(file.name).toBe('out.png');
    expect(encode.mock.calls[0]?.at(1)).toMatchObject({
      output: { mimeChoice: 'image/webp', quality: 0.4, stripMetadata: true },
      hideSourceName: false,
    });
    expect(saved).not.toHaveBeenCalled();
    expect(isOpen()).toBe(true);
  });

  it('is of the picture that was open, also when the next one is asked for at once', async () => {
    const encode = vi.fn(async () => sourceFile);
    const { editor, turn } = open(
      { src: 'missing.png' },
      {
        encodeSourceImage: encode,
        sourceToFile: async (src) => {
          if (src instanceof File) return src;
          throw new Error('Not found');
        },
      },
    );
    const sourceNames = (): unknown[] =>
      encode.mock.calls.map((call: unknown[]) => (call[1] as { sourceName: string }).sourceName);
    await new Promise((resolve) => editor.on('loaderror', resolve));
    await editor.load(named('first.png'));
    turn();
    const first = editor.export();
    const next = editor.load(named('second.png'));
    await first;
    expect(sourceNames()).toEqual(['first.png']);
    await next;

    // Asked for during a load that is then replaced, it is of the replacement.
    const replaced = editor.load(named('third.png'));
    const last = editor.export();
    await editor.load(named('fourth.png'));
    await expect(replaced).rejects.toMatchObject({ name: 'AbortError' });
    await last;
    expect(sourceNames()).toEqual(['first.png', 'fourth.png']);
  });

  it('rejects when no picture opened, when it fails, and once the editor closed', async () => {
    const broken = open({}, { loadImage: () => Promise.reject(new Error('Broken')) });
    await expect(broken.editor.export()).rejects.toThrow('No picture is open.');
    const failing = open({}, { encodeSourceImage: () => Promise.reject(new Error('Too big')) });
    const onError = vi.fn();
    failing.editor.on('saveerror', onError);
    await expect(failing.editor.export()).rejects.toThrow('Too big');
    expect(onError).not.toHaveBeenCalled();
    const waiting = open({}, { loadImage: () => new Promise(() => {}) });
    const result = waiting.editor.export();
    waiting.editor.destroy();
    await expect(result).rejects.toMatchObject({ name: 'AbortError' });
    await expect(waiting.editor.export()).rejects.toMatchObject({ name: 'AbortError' });
    await expect(waiting.editor.undo()).resolves.toBeUndefined();
  });

  it('tells a failed Save apart from a failed load', async () => {
    const { editor } = open({}, { encodeSourceImage: () => Promise.reject(new Error('Too big')) });
    const [onSave, onLoad] = [vi.fn(), vi.fn()];
    editor.on('saveerror', onSave);
    editor.on('loaderror', onLoad);
    await loaded(editor);
    document.querySelector<HTMLElement>('.iris-button-export')?.click();
    await vi.waitFor(() => expect(onSave).toHaveBeenCalledOnce());
    expect(onSave.mock.calls[0]?.[0]).toMatchObject({ message: 'Too big' });
    expect(onLoad).not.toHaveBeenCalled();
  });
});

describe('load', () => {
  it('starts over with the new picture, on the open tool', async () => {
    const encode = vi.fn(async () => sourceFile);
    const { editor, turn } = open({}, { encodeSourceImage: encode });
    await loaded(editor);
    turn();
    document.querySelector<HTMLElement>('[data-utility-id="fill"]')?.click();
    await editor.load(named('second.png'));
    expect(editor).toMatchObject({ hasEdits: false, canUndo: false, canRedo: false });
    expect(document.querySelector('[aria-selected="true"]')?.getAttribute('data-utility-id')).toBe(
      'fill',
    );
    await editor.export();
    expect(encode.mock.calls[0]?.at(1)).toMatchObject({ sourceName: 'second.png' });
  });

  it('keeps the picture and its edits when the next one fails', async () => {
    const { editor, turn } = open(
      {},
      {
        sourceToFile: async (src) => {
          if (src === 'missing.png') throw new Error('Not found');
          return sourceFile;
        },
      },
    );
    const onError = vi.fn();
    editor.on('loaderror', onError);
    await loaded(editor);
    turn();
    await expect(editor.load('missing.png')).rejects.toThrow('Not found');
    expect(onError).toHaveBeenCalledOnce();
    expect(editor.hasEdits).toBe(true);
    expect(document.querySelector('[role="alert"]')?.textContent).toContain('Not found');
    expect(document.querySelector<HTMLButtonElement>('.iris-button-export')?.disabled).toBe(false);
  });

  it('opens a picture after the first one failed', async () => {
    const { editor } = open(
      { src: 'missing.png' },
      {
        sourceToFile: async (src) => {
          if (src === 'missing.png') throw new Error('Not found');
          return sourceFile;
        },
      },
    );
    await new Promise((resolve) => editor.on('loaderror', resolve));
    expect(document.querySelector('.iris-stage-status')?.textContent).toBe('Not found');
    await editor.load(sourceFile);
    expect(document.querySelector('.iris-stage-status')).toBeNull();
    await expect(editor.export()).resolves.toBeInstanceOf(File);
  });

  it('can try another picture as soon as one fails', async () => {
    const { editor } = open(
      { src: 'missing.png' },
      {
        sourceToFile: async (src) => {
          if (src === 'missing.png') throw new Error('Not found');
          return new Promise(() => {});
        },
      },
    );
    await new Promise<void>((resolve) => {
      editor.on('loaderror', () => {
        void editor.load('slow.png').catch(() => {});
        resolve();
      });
    });
    expect(document.querySelector('.iris-stage-status')?.textContent).toBe('Loading image…');
  });

  it('gives way to a newer load, even when the first one never ends', async () => {
    const signals: Array<AbortSignal | null | undefined> = [];
    const { editor } = open(
      {
        src: 'https://example.com/slow.png',
        fetch: (_url, { signal }) => {
          signals.push(signal);
          return new Promise(() => {});
        },
      },
      { sourceToFile: (await import('./source-image.js')).sourceToFile },
    );
    const onError = vi.fn();
    editor.on('loaderror', onError);
    const second = editor.load('https://example.com/also-slow.png');
    await editor.load(sourceFile);
    await expect(second).rejects.toMatchObject({ name: 'AbortError' });
    expect(signals.map((signal) => signal?.aborted)).toEqual([true, true]);
    expect(onError).not.toHaveBeenCalled();
  });
});

describe('confirm', () => {
  it("asks the page's own question at once, and stays open on anything but yes", async () => {
    let answer: unknown = false;
    const confirm = vi.fn(() => answer as boolean);
    const { editor, turn } = open({ confirm });
    await loaded(editor);
    turn();
    closeButton()?.click();
    answer = undefined;
    closeButton()?.click();
    expect(isOpen()).toBe(true);
    expect(confirm).toHaveBeenCalledWith('Close without saving your changes?');
    answer = true;
    closeButton()?.click();
    expect(isOpen()).toBe(false);
  });

  it.each([
    ['nothing', () => null],
    ['a promise of an object', () => Promise.resolve({ isConfirmed: false })],
    ['a promise that fails', () => Promise.reject(new Error('Dismissed'))],
  ])('stays open and usable when the page answers with %s', async (_, answer) => {
    const confirm = vi.fn(answer as unknown as () => boolean);
    const { editor, turn } = open({ confirm });
    await loaded(editor);
    turn();
    closeButton()?.click();
    await tick();
    await tick();
    expect(isOpen()).toBe(true);
    expect(editor.element.getAttribute('aria-modal')).toBe('true');
    closeButton()?.click();
    expect(confirm).toHaveBeenCalledTimes(2);
  });

  it('waits for a promise, asks only once meanwhile, and leaves the keys to the page', async () => {
    const answers: Array<(yes: boolean) => void> = [];
    const willClose = vi.fn(() => true);
    const confirm = vi.fn(() => new Promise<boolean>((resolve) => answers.push(resolve)));
    const { editor, turn } = open({ confirm, willClose });
    await loaded(editor);
    turn();
    closeButton()?.click();
    closeButton()?.click();
    pressEscape();
    expect(confirm).toHaveBeenCalledOnce();
    expect(editor.element.hasAttribute('aria-modal')).toBe(false);
    answers[0]?.(false);
    await tick();
    await tick();
    expect(isOpen()).toBe(true);
    expect(willClose).not.toHaveBeenCalled();
    expect(editor.element.getAttribute('aria-modal')).toBe('true');
    pressEscape();
    expect(confirm).toHaveBeenCalledTimes(2);
    answers[1]?.(true);
    await tick();
    expect(isOpen()).toBe(false);
  });
});

describe('storage', () => {
  it("keeps preferences where the page says, and leaves the browser's alone", async () => {
    const kept = new Map<string, string>([
      ['iris:prefs:v1:mine', JSON.stringify({ outputMimeChoice: 'image/webp' })],
    ]);
    const encode = vi.fn(async () => sourceFile);
    const { editor } = open(
      {
        storageScope: 'mine',
        storage: {
          getItem: (key) => kept.get(key) ?? null,
          setItem: (key, value) => kept.set(key, value),
          removeItem: (key) => kept.delete(key),
        },
      },
      { encodeSourceImage: encode },
    );
    await editor.export();
    expect(encode.mock.calls[0]?.at(1)).toMatchObject({ output: { mimeChoice: 'image/webp' } });
    expect(localStorage).toHaveLength(0);
  });
});
