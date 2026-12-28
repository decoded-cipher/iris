/* @vitest-environment jsdom */

import { act, createElement, createRef, StrictMode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EditorInstance, EditorOptions } from './types.js';

interface Opened extends Pick<EditorInstance, 'load' | 'destroy'> {
  readonly options: EditorOptions;
  emit(event: string, payload?: unknown): void;
}
const opened: Opened[] = [];

vi.mock('./editor.js', () => ({
  openEditor(options: EditorOptions) {
    const listeners = new Map<string, (payload: unknown) => void>();
    const editor = {
      options,
      emit: (event: string, payload?: unknown) => listeners.get(event)?.(payload),
      on: (event: string, listener: (payload: unknown) => void) => listeners.set(event, listener),
      load: vi.fn(async () => {}),
      destroy: vi.fn(),
    };
    opened.push(editor);
    return editor;
  },
}));

const { IrisEditor } = await import('./react.js');
type Props = Parameters<typeof IrisEditor>[0];
const EDITS = { version: 1, picture: { width: 4, height: 3 } } as const;

let root: Root;
const render = (props: Props, isStrict = false): void =>
  act(() => {
    const editor = createElement(IrisEditor, props);
    root.render(isStrict ? createElement(StrictMode, null, editor) : editor);
  });

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  document.body.innerHTML = '<div></div>';
  root = createRoot(document.body.firstElementChild as Element);
  opened.length = 0;
});
afterEach(() => act(() => root.unmount()));

describe('<IrisEditor>', () => {
  it('opens once in its own box, and closes with it', () => {
    render({ src: 'a.jpg', tool: 'filter', className: 'photo', style: { height: 500 } });
    render({ src: 'a.jpg', tool: 'crop', onLoad: () => {}, className: 'photo big' });
    expect(opened).toHaveLength(1);
    expect(opened[0]?.options).toEqual({
      src: 'a.jpg',
      tool: 'filter',
      container: document.querySelector('.photo.big'),
    });
    act(() => root.render(null));
    expect(opened[0]?.destroy).toHaveBeenCalledTimes(1);
  });

  it('calls the handlers of the last render', () => {
    const [first, last, onChange] = [vi.fn(), vi.fn(), vi.fn()];
    render({ src: 'a.jpg', onProcess: first });
    render({ src: 'a.jpg', onProcess: last, onChange });
    opened[0]?.emit('process', 'file');
    opened[0]?.emit('change', 'state');
    opened[0]?.emit('saveerror', 'nobody listens');
    expect(first).not.toHaveBeenCalled();
    expect(last).toHaveBeenCalledExactlyOnceWith('file');
    expect(onChange).toHaveBeenCalledExactlyOnceWith('state');
  });

  it('loads a new picture in the same editor, with its edits', () => {
    render({ src: 'a.jpg' });
    // Edits it handed back after a save.
    render({ src: 'a.jpg', edits: EDITS });
    expect(opened[0]?.load).not.toHaveBeenCalled();
    render({ src: 'b.jpg', edits: EDITS });
    expect(opened).toHaveLength(1);
    expect(opened[0]?.load).toHaveBeenCalledExactlyOnceWith('b.jpg', { edits: EDITS });
  });

  it('gives the open editor as its ref, also in strict mode', () => {
    const ref = createRef<EditorInstance>();
    render({ src: 'a.jpg', ref } as Props, true);
    // Strict mode opens everything twice, and closes the first.
    expect(opened).toHaveLength(2);
    expect(opened[0]?.destroy).toHaveBeenCalledTimes(1);
    expect(opened[1]?.destroy).not.toHaveBeenCalled();
    expect(opened[1]?.load).not.toHaveBeenCalled();
    expect(ref.current).toBe(opened[1]);
    act(() => root.render(null));
    expect(ref.current).toBeNull();
  });

  it('is an empty box on a server', () => {
    const html = renderToString(createElement(IrisEditor, { src: 'a.jpg', className: 'photo' }));
    expect(html).toBe('<div class="photo"></div>');
    expect(opened).toHaveLength(0);
  });
});
