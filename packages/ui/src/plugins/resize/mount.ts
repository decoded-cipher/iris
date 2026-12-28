/** The Resize screen: the picture as large as it will be saved, and a box for each side. */

import {
  clearResizeSide,
  isResizeNoOp,
  type ResizeState,
  resolveOutputSize,
  type SourceImage,
  type Store,
  setHeightPx,
  setLockAspect,
  setWidthPx,
} from 'iris-editor-core';
import { buildPreviewCanvas, paintPreview } from '../../canvas/preview-canvas.js';
import { buildResizePanel } from './panel.js';

export interface MountResizeOptions {
  readonly stageHost: HTMLElement;
  readonly utilHost: HTMLElement;
  readonly source: SourceImage;
  readonly store: Store<ResizeState>;
  /** Called after every change that should be one undo step. */
  readonly onCommit?: () => void;
}

export interface MountResizeHandle {
  destroy(): void;
}

export function mountResizeUtility(options: MountResizeOptions): MountResizeHandle {
  const { stageHost, utilHost, source, store } = options;
  const commit = options.onCommit ?? (() => {});
  const upstream = { width: source.width, height: source.height };

  const preview = buildPreviewCanvas();
  stageHost.appendChild(preview.container);
  // The rest of the picture, faint behind the controls.
  const page = stageHost.closest<HTMLElement>('.iris-modal');
  const around = document.createElement('canvas');
  around.className = 'iris-resize-around';
  around.setAttribute('aria-hidden', 'true');
  page?.prepend(around);

  function change(next: ResizeState): void {
    if (next === store.get()) return;
    store.update(() => next);
    commit();
  }
  const panel = buildResizePanel({
    onSide(side, pixels) {
      const state = store.get();
      if (pixels === null) change(clearResizeSide(state, side));
      else change((side === 'width' ? setWidthPx : setHeightPx)(state, pixels, upstream));
      // Also puts back a number that was not accepted.
      show();
    },
    onLock: (locked) => change(setLockAspect(store.get(), locked)),
  });
  utilHost.appendChild(panel.container);

  function paint(): void {
    const stage = preview.container.getBoundingClientRect();
    const { width: stageWidth, height: stageHeight } = stage;
    if (stageWidth <= 0 || stageHeight <= 0) return;
    const { width, height } = resolveOutputSize(store.get(), upstream);
    const x = Math.round((stageWidth - width) / 2);
    const y = Math.round((stageHeight - height) / 2);
    paintPreview(preview.canvas, stageWidth, stageHeight, (ctx) => {
      ctx.drawImage(source.bitmap, x, y, width, height);
    });
    if (!page) return;
    const bounds = page.getBoundingClientRect();
    paintPreview(around, bounds.width, bounds.height, (ctx) => {
      const left = stage.left - bounds.left;
      const top = stage.top - bounds.top;
      ctx.drawImage(source.bitmap, left + x, top + y, width, height);
      // Not behind the stage, where it would show through a see-through picture.
      ctx.clearRect(left, top, stageWidth, stageHeight);
    });
  }

  function show(): void {
    const state = store.get();
    const size = resolveOutputSize(state, upstream);
    const untouched = isResizeNoOp(state);
    panel.show({
      width: { value: size.width, set: !untouched && state.auto !== 'width' },
      height: { value: size.height, set: !untouched && state.auto !== 'height' },
      locked: state.lockAspect,
      original: upstream,
    });
  }

  show();
  paint();
  const resizeObserver = new ResizeObserver(paint);
  resizeObserver.observe(preview.container);
  const unsubscribe = store.subscribe(() => {
    show();
    paint();
  });

  return {
    destroy() {
      unsubscribe();
      resizeObserver.disconnect();
      preview.container.remove();
      around.remove();
      panel.container.remove();
    },
  };
}
