import {
  type AnnotateState,
  type AnnotateTool,
  addShape,
  createStore,
  initialAnnotateState,
  type Shape,
  type SourceImage,
  type Store,
  setActiveTool,
} from 'iris-editor-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createKit } from '../../kit.js';
import { type MountAnnotateHandle, mountAnnotateUtility } from './mount.js';

class StubResizeObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
(globalThis as unknown as { ResizeObserver: typeof StubResizeObserver }).ResizeObserver ??=
  StubResizeObserver;

const imageSize = { width: 400, height: 300 };
const SOURCE = {
  ...imageSize,
  bitmap: undefined as unknown as CanvasImageSource,
  mimeType: 'image/png',
} as unknown as SourceImage;

const LINE: Shape = {
  id: 'line',
  kind: 'arrow',
  x1: 100,
  y1: 100,
  x2: 200,
  y2: 100,
  color: '#000000',
  strokeWidth: 4,
  startCap: 'none',
  endCap: 'none',
};

let store: Store<AnnotateState>;
let handle: MountAnnotateHandle;
let stageHost: HTMLElement;
let utilHost: HTMLElement;
let commit: ReturnType<typeof vi.fn<() => void>>;

beforeEach(() => {
  // A stage of image size plus the padding (16px and 12px) gives a 1:1 viewport.
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(
    new DOMRect(0, 0, 432, 324),
  );
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  stageHost = document.createElement('div');
  utilHost = document.createElement('div');
  document.body.append(stageHost, utilHost);
  commit = vi.fn<() => void>();
  store = createStore<AnnotateState>(initialAnnotateState({ imageSize }));
  handle = mountAnnotateUtility({
    kit: createKit(),
    stageHost,
    utilHost,
    source: SOURCE,
    store,
    onCommit: commit,
  });
});

afterEach(() => {
  handle.destroy();
  stageHost.remove();
  utilHost.remove();
  vi.restoreAllMocks();
});

function use(tool: AnnotateTool): void {
  store.update((current) => setActiveTool(current, tool));
}

/** Press at image point `from`, optionally drag to `to`, and release. */
function press(from: [number, number], to: [number, number] = from): void {
  const hit = stageHost.querySelector<HTMLElement>('.iris-annotate-hit');
  const fire = (type: string, [x, y]: [number, number]): void => {
    const event = new MouseEvent(type, { bubbles: true, clientX: x + 16, clientY: y + 12 });
    Object.defineProperty(event, 'pointerId', { value: 1 });
    hit?.dispatchEvent(event);
  };
  fire('pointerdown', from);
  if (to !== from) fire('pointermove', to);
  fire('pointerup', to);
}

const button = (action: string): HTMLButtonElement | null =>
  stageHost.querySelector(`.iris-shape-toolbar-button[data-action="${action}"]`);
const toolbarHidden = () =>
  stageHost.querySelector<HTMLElement>('.iris-shape-toolbar:not(.iris-text-format)')?.hidden;
const picker = (side: string): HTMLButtonElement | null =>
  utilHost.querySelector(`button[data-side="${side}"]`);
const pick = (side: string, value: string): void => {
  picker(side)?.click();
  document.querySelector<HTMLElement>(`.iris-dropdown-item[data-value="${value}"]`)?.click();
};

describe('path tool', () => {
  beforeEach(() => use('path'));

  it('adds a point per press, commits each one, and finishes on the last point', () => {
    press([10, 10]);
    expect(store.get().shapes).toHaveLength(0);
    press([100, 10]);
    press([100, 80]);
    expect(store.get().shapes).toHaveLength(1);
    expect(store.get().shapes[0]).toMatchObject({
      kind: 'path',
      points: [
        { x: 10, y: 10 },
        { x: 100, y: 10 },
        { x: 100, y: 80 },
      ],
    });
    expect(commit).toHaveBeenCalledTimes(2);
    expect(toolbarHidden()).toBe(true);
    press([102, 81]);
    expect(commit).toHaveBeenCalledTimes(3);
    expect(store.get().draftPathId).toBeNull();
    expect(toolbarHidden()).toBe(false);
    // The first press beside it only lets it go.
    press([200, 200]);
    press([200, 200]);
    press([250, 200]);
    expect(store.get().shapes).toHaveLength(2);
  });

  it('starts with a line when the first press is dragged', () => {
    press([10, 10], [90, 10]);
    expect(store.get().shapes[0]).toMatchObject({ points: [{ x: 10 }, { x: 90 }] });
  });

  it('closes on the first point', () => {
    press([10, 10]);
    press([100, 10]);
    press([100, 80]);
    press([12, 12]);
    const shape = store.get().shapes[0];
    expect(shape?.kind === 'path' && shape.points.at(-1)).toEqual({ x: 10, y: 10 });
    expect(store.get().draftPathId).toBeNull();
  });

  it('finishes on Escape and keeps the shape selected', () => {
    press([10, 10]);
    press([100, 10]);
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(store.get().draftPathId).toBeNull();
    expect(store.get().selectedIds).toEqual([store.get().shapes[0]?.id]);
  });

  it('leaves an open popover its own keys', () => {
    use('path');
    press([10, 10], [90, 10]);
    utilHost.querySelector<HTMLButtonElement>('.iris-color-button')?.click();
    const swatch = document.querySelector('.iris-color-swatch');
    swatch?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(store.get().draftPathId).not.toBeNull();
  });

  it('forgets a lone first point when the tool changes', () => {
    press([10, 10]);
    utilHost.querySelector<HTMLElement>('[data-tool="arrow"]')?.click();
    utilHost.querySelector<HTMLElement>('[data-tool="path"]')?.click();
    press([100, 10]);
    expect(store.get().shapes).toHaveLength(0);
  });
});

describe('pressing with a drawing tool', () => {
  const RECT = { kind: 'rect', x: 50, y: 60, width: 80, height: 48 };

  it('places a default shape on a click, and the next click beside it only lets go', () => {
    use('rect');
    press([50, 60]);
    expect(store.get().shapes).toMatchObject([RECT]);
    expect(store.get().selectedIds).toEqual([store.get().shapes[0]?.id]);
    press([300, 250]);
    expect(store.get().shapes).toHaveLength(1);
    expect(store.get().selectedIds).toEqual([]);
    press([300, 250]);
    expect(store.get().shapes).toHaveLength(2);
    expect(commit).toHaveBeenCalledTimes(2);
  });

  it('selects on a click, and draws on a drag even over another shape', () => {
    use('rect');
    press([50, 60]);
    press([300, 250]);
    use('ellipse');
    press([90, 80]);
    expect(store.get()).toMatchObject({ shapes: [RECT], activeTool: 'ellipse' });
    expect(store.get().selectedIds).toEqual([store.get().shapes[0]?.id]);
    press([300, 250]);
    press([90, 80], [200, 200]);
    expect(store.get().shapes).toMatchObject([RECT, { kind: 'ellipse', width: 110, height: 120 }]);
  });

  it('moves the selected shape when that is dragged', () => {
    use('rect');
    press([50, 60]);
    press([90, 80], [110, 90]);
    expect(store.get().shapes).toMatchObject([{ ...RECT, x: 70, y: 70 }]);
  });

  it('ends a text with a press that does nothing else', () => {
    use('text');
    press([100, 100]);
    const field = stageHost.querySelector<HTMLTextAreaElement>('.iris-annotate-text-editor');
    expect(field?.value).toBe('Text');
    press([300, 250]);
    expect(store.get().shapes).toHaveLength(1);
    expect(store.get().selectedIds).toEqual([]);
  });
});

describe('eraser', () => {
  it('erases on a tap as one step, and does nothing on empty canvas', () => {
    store.update((current) => addShape(current, LINE));
    use('eraser');
    press([10, 200]);
    expect(commit).not.toHaveBeenCalled();
    press([150, 104]);
    expect(store.get().shapes).toHaveLength(0);
    expect(commit).toHaveBeenCalledTimes(1);
  });
});

describe('insert', () => {
  it('is one undo step', () => {
    use('rect');
    utilHost.querySelector<HTMLButtonElement>('.iris-annotate-insert')?.click();
    expect(store.get().shapes).toHaveLength(1);
    expect(commit).toHaveBeenCalledOnce();
    // A click without a pointer opens the exact position, as for a keyboard user.
    expect(document.querySelector('.iris-position-popover')).not.toBeNull();
  });
});

describe('shape toolbar', () => {
  beforeEach(() => store.update((current) => addShape(current, LINE)));

  it('duplicates, brings to front and deletes the selected shape', () => {
    button('duplicate')?.click();
    expect(store.get().shapes).toHaveLength(2);
    expect(button('bringToFront')?.getAttribute('aria-disabled')).toBe('true');
    store.update((current) => ({ ...current, selectedIds: ['line'] }));
    button('bringToFront')?.click();
    expect(store.get().shapes.at(-1)?.id).toBe('line');
    button('delete')?.focus();
    button('delete')?.click();
    expect(store.get().shapes).toHaveLength(1);
    expect(toolbarHidden()).toBe(true);
    expect(utilHost.contains(document.activeElement)).toBe(true);
  });

  it('hands focus to the panel when a key press hides it', () => {
    button('duplicate')?.focus();
    document.activeElement?.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    expect(toolbarHidden()).toBe(true);
    expect(utilHost.contains(document.activeElement)).toBe(true);
  });

  it('duplicates on Ctrl+D', () => {
    const event = new KeyboardEvent('keydown', { key: 'd', ctrlKey: true, cancelable: true });
    document.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(store.get().shapes).toHaveLength(2);
  });
});

describe('line and arrow ends', () => {
  it('draws a plain line, whose ends can be changed without changing the arrow style', () => {
    use('line');
    press([10, 10], [110, 10]);
    expect(store.get().shapes[0]).toMatchObject({
      kind: 'arrow',
      startCap: 'none',
      endCap: 'none',
    });
    expect(picker('end')?.dataset.value).toBe('none');
    pick('end', 'circle');
    expect(store.get().shapes[0]).toMatchObject({ endCap: 'circle' });
    expect(store.get().currentStyle.arrowEnd).toBe('arrow');
  });

  it('remembers the ends picked with the arrow tool', () => {
    use('arrow');
    pick('start', 'bar');
    press([10, 10], [110, 10]);
    expect(store.get().shapes[0]).toMatchObject({ startCap: 'bar', endCap: 'arrow' });
  });
});
