/** Crop and zoom: the view always fits the crop, and the wheel moves the picture inside it. */

import {
  computeViewport,
  createStore,
  initialCropState,
  ViewportController,
} from 'iris-editor-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { stagePadding } from '../../canvas/preview-canvas.js';
import { createKit } from '../../kit.js';
import { mountCropUtility } from './mount.js';

// jsdom lacks ResizeObserver and pointer-capture; stub both.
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
  width: 4000,
  height: 3000,
  bitmap: undefined as unknown as CanvasImageSource,
  mimeType: 'image/png',
} as const;

const STAGE_BOUNDS = { width: 1280, height: 800 };

function withStubbedBoundingRect<T>(width: number, height: number, body: () => T): T {
  // jsdom returns 0x0 from getBoundingClientRect by default — patch it for this scope.
  const original = HTMLElement.prototype.getBoundingClientRect;
  const stubRect: DOMRect = {
    x: 0,
    y: 0,
    left: 0,
    top: 0,
    right: width,
    bottom: height,
    width,
    height,
    toJSON: () => ({}),
  };
  HTMLElement.prototype.getBoundingClientRect = () => stubRect;
  try {
    return body();
  } finally {
    HTMLElement.prototype.getBoundingClientRect = original;
  }
}

function dispatchPointer(
  target: HTMLElement,
  type: 'pointerdown' | 'pointermove' | 'pointerup',
  clientX: number,
  clientY: number,
  pointerId = 1,
): void {
  // jsdom's PointerEvent support is partial — MouseEvent + pointerId is enough for our handler.
  const evt = new MouseEvent(type, {
    clientX,
    clientY,
    button: 0,
    bubbles: true,
    cancelable: true,
  });
  Object.defineProperty(evt, 'pointerId', { value: pointerId });
  target.dispatchEvent(evt);
}

describe('crop and zoom', () => {
  let stageHost: HTMLElement;
  let utilHost: HTMLElement;

  beforeEach(() => {
    stageHost = document.createElement('div');
    utilHost = document.createElement('div');
    document.body.appendChild(stageHost);
    document.body.appendChild(utilHost);
  });

  afterEach(() => {
    stageHost.remove();
    utilHost.remove();
  });

  /** Crop open with the middle quarter of the picture chosen. */
  function openCrop(controller: ViewportController, onCommit = () => {}) {
    const store = createStore({
      ...initialCropState({
        imageSize: { width: SOURCE.width, height: SOURCE.height },
        presets: [[undefined, 'Free'] as const],
        filter: undefined,
      }),
      rect: {
        x: SOURCE.width / 4,
        y: SOURCE.height / 4,
        width: SOURCE.width / 2,
        height: SOURCE.height / 2,
      },
    });
    const handle = mountCropUtility({
      kit: createKit(),
      stageHost,
      utilHost,
      source: SOURCE as never,
      presets: [[undefined, 'Free'] as const],
      presetFilter: undefined,
      store,
      viewport: controller,
      onCommit,
    });
    return { store, handle };
  }

  for (const zoom of [0.5, 1, 4]) {
    it(`opens fitted to the crop when the other tools are zoomed to ${zoom}×`, () => {
      withStubbedBoundingRect(STAGE_BOUNDS.width, STAGE_BOUNDS.height, () => {
        const controller = new ViewportController({ zoom, panX: 30, panY: 0 });
        const { store, handle } = openCrop(controller);
        const before = store.get().rect;
        const fitted = computeViewport(
          { ...STAGE_BOUNDS, padding: stagePadding(STAGE_BOUNDS) },
          before,
        );
        expect(controller.shown).toMatchObject({
          x: expect.closeTo(fitted.displayRect.x),
          width: expect.closeTo(fitted.displayRect.width),
        });

        // The picture follows the pointer, so the crop moves the other way.
        const target = stageHost.querySelector<HTMLElement>('.iris-stage-body') as HTMLElement;
        dispatchPointer(target, 'pointerdown', 640, 400);
        dispatchPointer(target, 'pointermove', 740, 400);
        dispatchPointer(target, 'pointerup', 740, 400);
        expect(store.get().rect.x - before.x).toBeCloseTo(-100 / fitted.scale, 1);
        expect(store.get().rect.y).toBeCloseTo(before.y, 5);
        handle.destroy();
      });
    });
  }

  it('stops at the largest crop of its shape, and opens it all on a new push', () => {
    vi.useFakeTimers();
    withStubbedBoundingRect(STAGE_BOUNDS.width, STAGE_BOUNDS.height, () => {
      const controller = new ViewportController();
      const { store, handle } = openCrop(controller);
      store.set({ rect: { x: 1000, y: 1000, width: 2000, height: 1000 } });
      const middle = { x: STAGE_BOUNDS.width / 2, y: STAGE_BOUNDS.height / 2 };
      const zoomOut = (steps: number) => {
        for (let i = 0; i < steps; i++) {
          controller.mover?.zoomAt(0.99, middle);
          vi.advanceTimersByTime(16);
        }
      };
      const largest = {
        x: expect.closeTo(0),
        y: expect.closeTo(500),
        width: expect.closeTo(4000),
        height: expect.closeTo(2000),
      };
      // The long tail of one swipe on a trackpad.
      zoomOut(200);
      expect(store.get().rect).toEqual(largest);
      vi.advanceTimersByTime(300);
      zoomOut(5);
      expect(store.get().rect).toEqual(largest);
      zoomOut(10);
      expect(store.get().rect).toEqual({ x: 0, y: 0, width: 4000, height: 3000 });
      handle.destroy();
    });
    vi.useRealTimers();
  });

  it('takes the wheel and pinches while it is open, and records them once', () => {
    vi.useFakeTimers();
    withStubbedBoundingRect(STAGE_BOUNDS.width, STAGE_BOUNDS.height, () => {
      const controller = new ViewportController();
      const onCommit = vi.fn();
      const { store, handle } = openCrop(controller, onCommit);
      const middle = { x: STAGE_BOUNDS.width / 2, y: STAGE_BOUNDS.height / 2 };
      for (let i = 0; i < 4; i++) controller.mover?.zoomAt(2 ** 0.25, middle);
      expect(store.get().rect.x).toBeCloseTo(1500);
      expect(store.get().rect.width).toBeCloseTo(1000);
      controller.mover?.panBy(10, 0);
      expect(store.get().rect.x).toBeLessThan(1500);
      expect(onCommit).not.toHaveBeenCalled();
      vi.advanceTimersByTime(300);
      expect(onCommit).toHaveBeenCalledTimes(1);

      controller.mover?.zoomAt(2, middle);
      handle.destroy();
      vi.advanceTimersByTime(300);
      expect(onCommit).toHaveBeenCalledTimes(1);
      expect(controller.mover).toBeNull();
      expect(controller.getTransform().zoom).toBe(1);
    });
    vi.useRealTimers();
  });
});
