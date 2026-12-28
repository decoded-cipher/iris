/* @vitest-environment jsdom */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { EditorInstance, EditorOptions } from './types.js';

interface Opened extends Pick<EditorInstance, 'load' | 'destroy'> {
  readonly options: EditorOptions;
  emit(event: string, payload?: unknown): void;
}
const opened: Opened[] = [];

vi.mock('./editor.js', () => ({
  openEditor(options: EditorOptions) {
    const listeners = new Map<string, (payload: unknown) => void>();
    const emit = (event: string, payload?: unknown): void => listeners.get(event)?.(payload);
    const editor = {
      options,
      emit,
      on: (event: string, listener: (payload: unknown) => void) => listeners.set(event, listener),
      load: vi.fn(async () => {}),
      destroy: vi.fn(() => emit('destroy', {})),
    };
    opened.push(editor);
    return editor;
  },
}));

const { IrisEditorElement } = await import('./element.js');
const settled = (): Promise<void> => new Promise((resolve) => setTimeout(resolve));
const EDITS = { version: 1, picture: { width: 4, height: 3 } } as const;

beforeEach(async () => {
  document.body.replaceChildren();
  await settled();
  opened.length = 0;
});

describe('<iris-editor>', () => {
  it('opens inside itself, by its attributes', async () => {
    document.body.innerHTML =
      '<iris-editor src="a.jpg" tool="filter" tools="crop, filter" hide="scale toolList" theme="auto" storage-scope="me"></iris-editor>';
    await settled();
    expect(opened).toHaveLength(1);
    expect(opened[0]?.options).toMatchObject({
      src: 'a.jpg',
      tool: 'filter',
      tools: ['crop', 'filter'],
      hide: ['scale', 'toolList'],
      theme: 'auto',
      storageScope: 'me',
      container: document.querySelector('iris-editor'),
    });
  });

  it('waits for a picture, and takes everything that is set in one go', async () => {
    const element = document.createElement('iris-editor');
    element.setAttribute('theme', 'dark');
    document.body.append(element);
    await settled();
    expect(element.editor).toBeUndefined();
    const picture = new Blob(['x']);
    element.edits = EDITS;
    element.src = picture;
    element.options = { theme: 'light' };
    await settled();
    expect(opened).toHaveLength(1);
    expect(element.editor).toBe(opened[0]);
    expect(opened[0]?.options).toMatchObject({ src: picture, edits: EDITS, theme: 'light' });
  });

  it('keeps what was set before its code was there', async () => {
    const early = { src: 'a.jpg', edits: EDITS, options: { tool: 'crop' } };
    const element = document.createElement('iris-early');
    Object.assign(element, early);
    document.body.append(element);
    customElements.define('iris-early', class extends IrisEditorElement {});
    await settled();
    expect(opened[0]?.options).toMatchObject({ src: 'a.jpg', edits: EDITS, tool: 'crop' });
  });

  it('loads a new picture in the same editor, with only the edits given for it', async () => {
    document.body.innerHTML = '<iris-editor src="a.jpg"></iris-editor>';
    const element = document.querySelector('iris-editor');
    if (!element) throw new Error('No element');
    element.edits = EDITS;
    await settled();
    element.setAttribute('src', 'b.jpg');
    await settled();
    element.src = 'c.jpg';
    element.edits = EDITS;
    await settled();
    // Saved edits a page hands back are for the picture that is open: nothing to do.
    element.edits = { ...EDITS };
    element.src = 'c.jpg';
    await settled();
    expect(opened).toHaveLength(1);
    expect(vi.mocked(opened[0]?.load)?.mock.calls).toEqual([
      ['b.jpg', { edits: null }],
      ['c.jpg', { edits: EDITS }],
    ]);
  });

  it('stays open when it is moved, and closes when it is removed or has no picture', async () => {
    document.body.innerHTML = '<div></div><iris-editor src="a.jpg"></iris-editor>';
    const element = document.querySelector('iris-editor');
    if (!element) throw new Error('No element');
    element.edits = EDITS;
    await settled();
    document.querySelector('div')?.append(element);
    await settled();
    expect(opened[0]?.destroy).not.toHaveBeenCalled();
    element.remove();
    await settled();
    expect(opened[0]?.destroy).toHaveBeenCalledTimes(1);
    expect(element.editor).toBeUndefined();
    document.body.append(element);
    await settled();
    // With its edits: without them it could show what they hide.
    expect(opened[1]?.options).toMatchObject({ src: 'a.jpg', edits: EDITS });
    element.src = null;
    await settled();
    expect(opened[1]?.destroy).toHaveBeenCalledTimes(1);
  });

  it('sends the events under names of its own', async () => {
    document.body.innerHTML = '<iris-editor src="a.jpg"></iris-editor>';
    await settled();
    const element = document.querySelector('iris-editor');
    const onProcess = vi.fn();
    const onBody = vi.fn();
    element?.addEventListener('iris-process', ({ detail }) => onProcess(detail));
    document.body.addEventListener('iris-process', onBody);
    const payload = { dest: new File([], 'a.png'), edits: EDITS };
    opened[0]?.emit('process', payload);
    expect(onProcess).toHaveBeenCalledExactlyOnceWith(payload);
    expect(onBody).not.toHaveBeenCalled();
  });
});
