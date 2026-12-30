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
  type ViewportController,
} from 'iris-editor-core';
import {
  buildPreviewCanvas,
  fadeOutside,
  paintPreview,
  spaceAround,
  spreadCanvas,
} from '../../canvas/preview-canvas.js';
import { layoutSize } from '../../dom/layout-box.js';
import { onThemeChange } from '../../dom/on-theme-change.js';
import type { Kit } from '../../kit.js';
import { buildResizePanel } from './panel.js';

export interface MountResizeOptions {
  readonly kit: Kit;
  readonly stageHost: HTMLElement;
  readonly utilHost: HTMLElement;
  readonly source: SourceImage;
  readonly store: Store<ResizeState>;
  readonly viewport?: ViewportController;
  /** Called after every change that should be one undo step. */
  readonly onCommit?: () => void;
}

export interface MountResizeHandle {
  destroy(): void;
}

export function mountResizeUtility(options: MountResizeOptions): MountResizeHandle {
  const { stageHost, utilHost, source, store, viewport } = options;
  const commit = options.onCommit ?? (() => {});
  const upstream = { width: source.width, height: source.height };

  const preview = buildPreviewCanvas(source);
  stageHost.appendChild(preview.container);
  spreadCanvas(preview.canvas, stageHost);
  // The picture has one size here, and other tools must not come back zoomed.
  if (viewport) viewport.mover = { zoomAt() {}, panBy() {}, still: true };

  function change(next: ResizeState): void {
    if (next === store.get()) return;
    store.update(() => next);
    commit();
  }
  const panel = buildResizePanel({
    kit: options.kit,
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
    const stage = layoutSize(preview.container);
    if (stage.width <= 0 || stage.height <= 0) return;
    const { width, height } = resolveOutputSize(store.get(), upstream);
    const around = spaceAround(stageHost);
    // Clear of what is over the picture, and of the tools when they are at the side.
    const gap = 12;
    const left = around.left > 0 ? gap : 0;
    const right = around.right > 0 ? gap : 0;
    const bottom = options.kit.choices.layout.controls === 'top' ? gap : 0;
    const x = Math.round((stage.width - width) / 2);
    const y = Math.round((stage.height + gap - bottom - height) / 2);
    const draw = (ctx: CanvasRenderingContext2D): void => {
      ctx.drawImage(source.bitmap, x, y, width, height);
      fadeOutside(ctx, stage, around, () =>
        ctx.rect(left, gap, stage.width - left - right, stage.height - gap - bottom),
      );
    };
    paintPreview(preview.canvas, { stage, around }, draw);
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
  const stopThemeWatch = onThemeChange(stageHost, paint);
  const unsubscribe = store.subscribe(() => {
    show();
    paint();
  });

  return {
    destroy() {
      if (viewport) viewport.mover = null;
      unsubscribe();
      resizeObserver.disconnect();
      stopThemeWatch();
      preview.container.remove();
      preview.canvas.remove();
      panel.container.remove();
    },
  };
}
