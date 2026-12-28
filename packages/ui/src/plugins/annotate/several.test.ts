import {
  type AnnotateState,
  type AnnotateTool,
  addShape,
  createStore,
  type EllipseShape,
  initialAnnotateState,
  type RectShape,
  type Shape,
  type SourceImage,
  type Store,
  selectShapes,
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

const LOOK = { strokeColor: '#000000', strokeWidth: 0, fillColor: '#ffffff' } as const;
const RED: RectShape = { id: 'red', kind: 'rect', x: 20, y: 20, width: 40, height: 40, ...LOOK };
const BLUE: EllipseShape = {
  id: 'blue',
  kind: 'ellipse',
  x: 120,
  y: 20,
  width: 40,
  height: 40,
  ...LOOK,
};
const LINE: Shape = {
  id: 'line',
  kind: 'arrow',
  x1: 20,
  y1: 200,
  x2: 160,
  y2: 200,
  color: '#000000',
  strokeWidth: 4,
};
const IN_RED: [number, number] = [40, 40];
const IN_BLUE: [number, number] = [140, 40];

let store: Store<AnnotateState>;
let handle: MountAnnotateHandle;
let stageHost: HTMLElement;
let utilHost: HTMLElement;
const commit = vi.fn<(merge?: string) => void>();
const announce = vi.fn<(message: string) => void>();

beforeEach(() => {
  // A stage of image size plus the padding (16px and 12px) gives a 1:1 viewport.
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(
    new DOMRect(0, 0, 432, 324),
  );
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  commit.mockClear();
  announce.mockClear();
  stageHost = document.createElement('div');
  utilHost = document.createElement('div');
  document.body.append(stageHost, utilHost);
  const empty = setActiveTool(initialAnnotateState({ imageSize }), 'select');
  store = createStore(selectShapes([RED, BLUE, LINE].reduce(addShape, empty), []));
  handle = mountAnnotateUtility({
    kit: createKit(),
    stageHost,
    utilHost,
    source: SOURCE,
    store,
    onCommit: commit,
    onAnnounce: announce,
  });
});

afterEach(() => {
  handle.destroy();
  stageHost.remove();
  utilHost.remove();
  vi.restoreAllMocks();
});

const use = (tool: AnnotateTool): void => store.update((now) => setActiveTool(now, tool));
const select = (...ids: string[]): void => store.update((now) => selectShapes(now, ids));
const selected = (): ReadonlyArray<string> => store.get().selectedIds;
const shape = (id: string): Shape | undefined => store.get().shapes.find((one) => one.id === id);
const handleOf = (selector: string) => stageHost.querySelector<HTMLElement>(selector);
const KNOB = '.iris-annotate-rotate-handle';
const outline = () => handleOf('.iris-box-outline');

/** Drag from one image point to another, or click without the second. */
function drag(
  from: [number, number],
  to: [number, number] = from,
  { shiftKey = false, on = '.iris-annotate-hit', type = 'pointerup' } = {},
): void {
  const fire = (name: string, [x, y]: [number, number]): void => {
    const at = { clientX: x + 16, clientY: y + 12, shiftKey, bubbles: true };
    const event = new MouseEvent(name, at);
    Object.defineProperty(event, 'pointerId', { value: 1 });
    handleOf(on)?.dispatchEvent(event);
  };
  fire('pointerdown', from);
  if (to !== from) fire('pointermove', to);
  fire(type, to);
}
const shiftClick = (at: [number, number]): void => drag(at, at, { shiftKey: true });

function key(name: string, more: KeyboardEventInit = {}): KeyboardEvent {
  const event = new KeyboardEvent('keydown', {
    key: name,
    bubbles: true,
    cancelable: true,
    ...more,
  });
  document.dispatchEvent(event);
  return event;
}

describe('choosing drawings', () => {
  it('adds one with a Shift click and takes it out with another', () => {
    drag(IN_RED);
    shiftClick(IN_BLUE);
    expect(selected()).toEqual(['red', 'blue']);
    shiftClick(IN_RED);
    expect(selected()).toEqual(['blue']);
    expect(commit).not.toHaveBeenCalled();
  });

  it('keeps the rest when Shift clicks beside them all', () => {
    select('red', 'blue');
    shiftClick([300, 100]);
    expect(selected()).toEqual(['red', 'blue']);
    drag([300, 100]);
    expect(selected()).toEqual([]);
  });

  it('leaves only the one clicked', () => {
    select('red', 'blue');
    drag(IN_BLUE);
    expect(selected()).toEqual(['blue']);
  });

  it('works from any drawing tool, where a drag with Shift still draws', () => {
    use('rect');
    shiftClick(IN_RED);
    shiftClick(IN_BLUE);
    expect(selected()).toEqual(['red', 'blue']);
    drag([200, 60], [260, 100], { shiftKey: true });
    expect(store.get().shapes.at(-1)).toMatchObject({ kind: 'rect', width: 60, height: 60 });
    expect(selected()).toHaveLength(1);
  });

  it('takes all that a frame touches, and more with Shift', () => {
    drag([5, 5], [130, 30]);
    expect(selected()).toEqual(['red', 'blue']);
    drag([5, 190], [30, 210], { shiftKey: true });
    expect(selected()).toEqual(['red', 'blue', 'line']);
    drag([5, 190], [30, 210]);
    expect(selected()).toEqual(['line']);
  });

  it('takes all of them with Ctrl+A, and none with Escape', () => {
    expect(key('a', { ctrlKey: true }).defaultPrevented).toBe(true);
    expect(selected()).toEqual(['red', 'blue', 'line']);
    expect(announce).toHaveBeenLastCalledWith('Selected: 3.');
    key('Escape');
    expect(selected()).toEqual([]);
    expect(commit).not.toHaveBeenCalled();
  });

  it('leaves Ctrl+A to a field somebody types in', () => {
    const field = document.createElement('input');
    stageHost.append(field);
    const event = new KeyboardEvent('keydown', { key: 'a', ctrlKey: true, bubbles: true });
    field.dispatchEvent(event);
    expect(selected()).toEqual([]);
  });
});

describe('several selected drawings', () => {
  beforeEach(() => select('red', 'blue'));

  it('move together by any of them, as one step', () => {
    drag(IN_BLUE, [150, 60]);
    expect(shape('red')).toMatchObject({ x: 30, y: 40 });
    expect(shape('blue')).toMatchObject({ x: 130, y: 40 });
    expect(selected()).toEqual(['red', 'blue']);
    expect(commit).toHaveBeenCalledOnce();
    key('ArrowLeft');
    key('ArrowLeft');
    expect(shape('red')).toMatchObject({ x: 28 });
    expect(commit.mock.lastCall).toEqual(['nudge red,blue']);
  });

  it('go back when the drag is cancelled', () => {
    drag(IN_BLUE, [150, 60], { type: 'pointercancel' });
    expect(shape('red')).toEqual(RED);
    expect(shape('blue')).toEqual(BLUE);
    expect(commit).not.toHaveBeenCalled();
  });

  it('turn about their middle, with an outline that turns along until release', () => {
    expect(outline()?.style.width).toBe('140px');
    let during = '';
    const stop = store.subscribe(() => {
      during = outline()?.style.transform ?? '';
    });
    // The knob hangs below the middle (90, 40); a quarter turn brings it to the left.
    drag([90, 80], [10, 40], { on: KNOB });
    stop();
    expect(during).toBe('rotate(90deg)');
    const red = shape('red');
    if (red?.kind !== 'rect') throw new Error('expected a rectangle');
    expect(red.rotation).toBe(90);
    expect(red.x).toBeCloseTo(70);
    expect(red.y).toBeCloseTo(-30);
    expect(outline()?.style.transform).toBe('rotate(0deg)');
    expect(Number.parseFloat(outline()?.style.width ?? '')).toBeCloseTo(40);
    expect(commit).toHaveBeenCalledOnce();
  });

  it('scale from the opposite corner, places and sizes alike', () => {
    drag([160, 60], [300, 100], { on: '[data-direction="br"]' });
    expect(shape('red')).toMatchObject({ x: 20, y: 20, width: 80, height: 80 });
    expect(shape('blue')).toMatchObject({ x: 220, y: 20, width: 80, height: 80 });
  });

  it('are copied, ordered and deleted together', () => {
    const press = (action: string): void =>
      stageHost
        .querySelector<HTMLElement>(
          `.iris-shape-toolbar:not(.iris-text-format) [data-action="${action}"]`,
        )
        ?.click();
    press('bringToFront');
    expect(store.get().shapes.map(({ id }) => id)).toEqual(['line', 'red', 'blue']);
    press('duplicate');
    expect(store.get().shapes).toHaveLength(5);
    expect(announce).toHaveBeenLastCalledWith('2 copies added and selected.');
    key('Delete');
    expect(store.get().shapes.map(({ id }) => id)).toEqual(['line', 'red', 'blue']);
    expect(commit).toHaveBeenCalledTimes(3);
  });

  it('offer what they have in common, and nothing that needs just one', () => {
    const shown = (): Array<string | null | undefined> =>
      [...utilHost.querySelectorAll<HTMLElement>('[data-field]')]
        .filter(({ hidden }) => !hidden)
        .map(({ dataset }) => dataset.field);
    expect(shown()).toEqual(['fillColor', 'outlineColor', 'outlineWidth']);
    expect(handleOf('[data-action="position"]')?.hidden).toBe(true);
    select('red', 'line');
    expect(shown()).toEqual([]);
  });
});

describe('one drawn stroke', () => {
  it('turns and scales by its points', () => {
    const points = [
      { x: 200, y: 100 },
      { x: 300, y: 100 },
    ];
    const stroke: Shape = {
      id: 'stroke',
      kind: 'freehand',
      points,
      color: '#000000',
      strokeWidth: 10,
    };
    store.update((now) => addShape(now, stroke));
    drag([250, 140], [100, 100], { on: KNOB });
    const turned = shape('stroke');
    if (turned?.kind !== 'freehand') throw new Error('expected a stroke');
    expect(turned.points[0]?.x).toBeCloseTo(250);
    expect(turned.points[0]?.y).toBeCloseTo(50);
    expect(turned.points[1]?.y).toBeCloseTo(150);
  });
});
