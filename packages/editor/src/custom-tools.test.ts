/* @vitest-environment jsdom */
import type { SavedEdits } from 'iris-editor-core';
import type { CustomTool, ToolControls } from 'iris-editor-ui';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openEditor } from './editor.js';
import { makeStubDeps, sourceFile } from './stub-dependencies.js';
import type { EditorInstance, EditorOptions } from './types.js';

interface Stamp {
  text: string;
  size: number;
}

const PICTURE = { width: 800, height: 600 };
const EDITS: SavedEdits = {
  version: 2,
  picture: PICTURE,
  custom: { stamp: { text: 'Draft', size: 20 } },
};

describe('a tool of the page’s own', () => {
  let editors: EditorInstance[] = [];
  /** What the tool got the last time it opened. */
  let controls: ToolControls<Stamp>;
  const close = vi.fn();

  beforeEach(() => {
    document.body.replaceChildren();
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe(): void {}
        disconnect(): void {}
      },
    );
    vi.stubGlobal('reportError', vi.fn());
  });
  afterEach(() => {
    for (const editor of editors) editor.destroy();
    editors = [];
    close.mockClear();
    vi.unstubAllGlobals();
  });

  const stamp = (change: Partial<CustomTool<Stamp>> = {}): CustomTool<Stamp> => ({
    id: 'stamp',
    label: 'Stamp',
    icon: '<svg viewBox="0 0 24 24"><path d="M4 20h16"/></svg>',
    state: { text: '', size: 20 },
    open(tool) {
      controls = tool;
      tool.panel.append('Stamp settings');
      return close;
    },
    paint() {},
    ...change,
  });

  async function open(options: Partial<EditorOptions> = {}): Promise<EditorInstance> {
    const editor = openEditor(
      { src: sourceFile, customTools: [stamp()], tool: 'stamp', ...options },
      makeStubDeps(),
    );
    editors.push(editor);
    const failed = await new Promise((resolve) => {
      editor.on('load', () => resolve(undefined));
      editor.on('loaderror', resolve);
    });
    if (failed) throw new Error((failed as { message: string }).message);
    return editor;
  }

  const buttons = (): (string | undefined)[] =>
    [...document.querySelectorAll<HTMLElement>('.iris-util-nav-button')].map(
      (button) => button.dataset.utilityId,
    );
  const pick = (id: string): void =>
    document.querySelector<HTMLElement>(`[data-utility-id="${id}"]`)?.click();
  const openTool = (): string | undefined =>
    document.querySelector<HTMLElement>('.iris-util-nav-button[aria-selected="true"]')?.dataset
      .utilityId;
  const alert = (): string => document.querySelector('[role="alert"]')?.textContent ?? '';

  it('comes after the built-in ones, or only where `tools` has it', async () => {
    await open();
    expect(buttons()).toHaveLength(10);
    expect(buttons().at(-1)).toBe('stamp');
    editors.pop()?.destroy();
    await open({ tools: ['stamp', 'crop'], tool: undefined });
    expect(buttons()).toEqual(['crop', 'stamp']);
    editors.pop()?.destroy();
    await open({ tools: ['crop'], edits: EDITS });
    expect(buttons()).toEqual(['crop']);
    expect(await editors[0]?.getEdits()).toEqual(EDITS);
  });

  it('gets its panel and the size of the picture, and is told when it closes', async () => {
    await open();
    expect(controls.picture).toEqual(PICTURE);
    expect(document.querySelector('.iris-util-main')?.textContent).toBe('Stamp settings');
    pick('crop');
    await vi.waitFor(() => expect(openTool()).toBe('crop'));
    expect(close).toHaveBeenCalledOnce();
    expect(document.querySelector('.iris-util-main')?.textContent).toBe('');
    controls.set({ text: 'late' });
    expect(editors[0]?.hasEdits).toBe(false);
  });

  it('has its changes undone, redone and reset like any other', async () => {
    const editor = await open();
    const onChange = vi.fn();
    editor.on('change', onChange);
    controls.set({ text: 'D' });
    controls.set({ text: 'Draft' });
    controls.commit();
    await vi.waitFor(() =>
      expect(onChange).toHaveBeenLastCalledWith({ hasEdits: true, canUndo: true, canRedo: false }),
    );
    await editor.undo();
    expect(controls.state).toEqual({ text: '', size: 20 });
    expect(editor).toMatchObject({ hasEdits: false, canUndo: false });
    await editor.redo();
    expect(controls.state).toEqual({ text: 'Draft', size: 20 });
    await editor.reset();
    expect(controls.state.text).toBe('');
    await editor.undo();
    expect(controls.state.text).toBe('Draft');
  });

  it('keeps an open change as a step when another tool is picked', async () => {
    const editor = await open();
    controls.set({ text: 'Draft' });
    pick('crop');
    await vi.waitFor(() => expect(openTool()).toBe('crop'));
    expect(editor.canUndo).toBe(true);
    await editor.undo();
    expect(openTool()).toBe('stamp');
    expect(controls.state.text).toBe('');
  });

  it('has a state only `set` can change', async () => {
    const editor = await open();
    controls.set({ text: 'Draft' });
    controls.commit();
    for (const step of ['undo', 'redo'] as const) {
      await editor[step]();
      expect(() => {
        (controls.state as Stamp).text = 'other';
      }).toThrow(TypeError);
    }
    expect(() => controls.set({ size: Number.NaN })).toThrow('state.size can’t be kept as JSON.');
    expect(controls.state).toEqual({ text: 'Draft', size: 20 });
  });

  it('is in the saved edits once it is used, and comes back', async () => {
    const editor = await open();
    expect(await editor.getEdits()).toEqual({ version: 1, picture: PICTURE });
    controls.set({ text: 'Draft' });
    const saved = await editor.getEdits();
    expect(saved).toEqual(EDITS);
    await editor.load(sourceFile, { edits: JSON.parse(JSON.stringify(saved)) });
    expect(editor).toMatchObject({ hasEdits: true, canUndo: false });
    expect(controls.state).toEqual({ text: 'Draft', size: 20 });
  });

  it('refuses edits that need a tool it doesn’t have, or that the tool refuses', async () => {
    await expect(open({ customTools: [], edits: EDITS })).rejects.toThrow('need the tool “stamp”');
    const read = (saved: unknown): Stamp => {
      if ((saved as Stamp).size > 10) throw new Error('Too big');
      return saved as Stamp;
    };
    await expect(open({ customTools: [stamp({ read })], edits: EDITS })).rejects.toThrow('Too big');
    const prepare = async (): Promise<void> => Promise.reject(new Error('No logo'));
    await expect(open({ customTools: [stamp({ prepare })], edits: EDITS })).rejects.toThrow(
      'No logo',
    );
  });

  it('gets ready once for each state, and opens nothing before', async () => {
    let ready: () => void = () => {};
    const prepare = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          ready = resolve;
        }),
    );
    await open({ customTools: [stamp({ prepare })] });
    expect(prepare).not.toHaveBeenCalled();
    controls.set({ text: 'Draft' });
    pick('annotate');
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(openTool()).toBe('stamp');
    ready();
    await vi.waitFor(() => expect(openTool()).toBe('annotate'));
    expect(prepare).toHaveBeenCalledWith({ text: 'Draft', size: 20 });
  });

  it('can be closed while it gets ready', async () => {
    const editor = await open({
      customTools: [stamp({ prepare: () => new Promise<void>(() => {}) })],
    });
    controls.set({ text: 'Draft' });
    pick('annotate');
    await new Promise((resolve) => setTimeout(resolve));
    editor.destroy();
    expect(close).toHaveBeenCalledOnce();
    expect(document.body.childElementCount).toBe(0);
  });

  it.each(['custom', 'constructor'])('can have the id `%s`', async (id) => {
    const edits: SavedEdits = { ...EDITS, custom: { [id]: { text: 'Draft', size: 20 } } };
    const editor = await open({ customTools: [stamp({ id })], tool: id, edits });
    expect(openTool()).toBe(id);
    expect(controls.state.text).toBe('Draft');
    expect(await editor.getEdits()).toEqual(edits);
  });

  it('leaves the rest working when it breaks', async () => {
    const broken = stamp({
      open() {
        throw new Error('Oops');
      },
    });
    await open({ customTools: [broken] });
    expect(alert()).toContain('“Stamp” doesn’t work. Oops');
    expect(reportError).toHaveBeenCalledWith(expect.objectContaining({ message: 'Oops' }));
    pick('crop');
    await vi.waitFor(() => expect(openTool()).toBe('crop'));
  });

  it.each([
    [{ id: 'My stamp' }, 'can’t have the id “My stamp”'],
    [{ id: 'flip' }, 'already a tool with the id “flip”'],
    [{ id: 'rotate' }, 'already a tool with the id “rotate”'],
    [{ state: { text: '', size: new Date() } }, 'stamp.state.size can’t be kept as JSON'],
    [{ paint: undefined }, 'needs the functions'],
  ])('throws for a mistake and leaves nothing behind (%#)', (mistake, message) => {
    const tool = { ...stamp(), ...mistake } as unknown as CustomTool;
    expect(() => openEditor({ src: sourceFile, customTools: [tool] }, makeStubDeps())).toThrow(
      message,
    );
    expect(document.body.childElementCount).toBe(0);
  });
});
