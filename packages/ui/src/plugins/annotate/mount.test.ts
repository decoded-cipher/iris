/** The floating toolbar's "Position and size": exact numbers for the selected shape. */

import {
  type AnnotateState,
  addShape,
  createStore,
  type EmojiShape,
  initialAnnotateState,
  type SourceImage,
  selectShapes,
} from 'iris-editor-core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createKit } from '../../kit.js';
import { mountAnnotateUtility } from './mount.js';

// jsdom lacks ResizeObserver and pointer-capture; stub both (mirrors the crop
// plugin's mount tests).
class StubResizeObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
(globalThis as unknown as { ResizeObserver: typeof StubResizeObserver }).ResizeObserver ??=
  StubResizeObserver;

const proto = HTMLElement.prototype as unknown as Record<string, () => void>;
if (typeof proto.setPointerCapture !== 'function') {
  proto.setPointerCapture = () => {};
  proto.releasePointerCapture = () => {};
}

const SOURCE = {
  width: 1200,
  height: 800,
  bitmap: undefined as unknown as CanvasImageSource,
  mimeType: 'image/png',
} as unknown as SourceImage;

const EMOJI: EmojiShape = {
  id: 'e1',
  kind: 'emoji',
  x: 520,
  y: 320,
  size: 160,
  emoji: '😀',
  rotation: 0,
};

describe('annotate mount — position and size', () => {
  let stageHost: HTMLElement;
  let utilHost: HTMLElement;

  beforeEach(() => {
    stageHost = document.createElement('div');
    utilHost = document.createElement('div');
    document.body.append(stageHost, utilHost);
  });

  afterEach(() => {
    stageHost.remove();
    utilHost.remove();
  });

  it('opens from the toolbar, resizes the shape, follows undo and closes with the selection', () => {
    const store = createStore<AnnotateState>(
      addShape(initialAnnotateState({ imageSize: { width: 1200, height: 800 } }), EMOJI),
    );
    const handle = mountAnnotateUtility({
      kit: createKit(),
      stageHost,
      utilHost,
      source: SOURCE,
      store,
    });
    const before = store.get();
    stageHost.querySelector<HTMLButtonElement>('[data-action="position"]')?.click();

    const fields = document.querySelectorAll<HTMLInputElement>('.iris-position-popover input');
    expect(document.activeElement).toBe(fields[0]);
    const size = [...fields].find((field) => field.dataset.field === 'size');
    if (!size) throw new Error('no Size field');
    size.value = '120';
    size.dispatchEvent(new Event('change'));
    expect(store.get().shapes[0]).toMatchObject({ size: 120 });

    store.update(() => before);
    expect(size.value).toBe('160');
    store.update((current) => selectShapes(current, []));
    expect(document.querySelector('.iris-position-popover')).toBeNull();
    handle.destroy();
  });

  it('keeps a number typed just before clicking away', () => {
    const store = createStore<AnnotateState>(
      addShape(initialAnnotateState({ imageSize: { width: 1200, height: 800 } }), EMOJI),
    );
    const handle = mountAnnotateUtility({
      kit: createKit(),
      stageHost,
      utilHost,
      source: SOURCE,
      store,
    });
    stageHost.querySelector<HTMLButtonElement>('[data-action="position"]')?.click();
    const field = document.activeElement as HTMLInputElement;
    // jsdom doesn't raise `change` on blur; the browser does.
    field.addEventListener('blur', () => field.dispatchEvent(new Event('change')));
    field.value = '40';
    document
      .querySelector('.iris-position-popover')
      ?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    expect(store.get().shapes[0]).toMatchObject({ x: 40 });
    handle.destroy();
  });
});
