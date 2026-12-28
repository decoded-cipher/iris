/** The Frame screen: a live preview of the framed picture, and its controls. */

import {
  type FramePresetId,
  type FrameState,
  frameInsets,
  frameOutputSize,
  type LaterEdits,
  onStickerImageReady,
  paintFrame,
  type Size,
  type SourceImage,
  type Store,
  setFrameColor,
  setFramePreset,
  setFrameSetting,
  type ViewportController,
} from 'iris-editor-core';
import { paintSpread, type StageView, spreadPicture } from '../../canvas/picture-spread.js';
import { buildPreviewCanvas } from '../../canvas/preview-canvas.js';
import { buildFramePanel } from './panel.js';

export interface MountFrameOptions {
  readonly stageHost: HTMLElement;
  readonly utilHost: HTMLElement;
  readonly source: SourceImage;
  readonly store: Store<FrameState>;
  readonly viewport?: ViewportController | undefined;
  readonly later?: LaterEdits | undefined;
  /** Names to show instead of the presets' own, by id. */
  readonly labels?: Partial<Record<FramePresetId, string>> | undefined;
  readonly onCommit?: (() => void) | undefined;
}

export interface MountFrameHandle {
  destroy(): void;
}

export function mountFrameUtility(options: MountFrameOptions): MountFrameHandle {
  const { stageHost, utilHost, source, store, viewport: controller, later } = options;
  const commit = options.onCommit ?? (() => {});

  const preview = buildPreviewCanvas();
  stageHost.appendChild(preview.container);
  const spread = spreadPicture(stageHost, preview.container, [preview.canvas], controller);

  const panel = buildFramePanel({
    initial: store.get(),
    labels: options.labels,
    onPreset(id) {
      if (store.get().presetId === id) return;
      store.update((current) => setFramePreset(current, id));
      commit();
    },
    onColor(color, done) {
      store.update((current) => setFrameColor(current, color));
      if (done) commit();
    },
    onSetting(setting, value, done) {
      store.update((current) => setFrameSetting(current, setting, value));
      if (done) commit();
    },
  });
  utilHost.appendChild(panel.container);
  panel.revealActive();

  function repaint(): void {
    const state = store.get();
    // Fit the frame too: Polaroid is larger than the picture.
    const out = frameOutputSize(state.presetId, source.width, source.height);
    const view = spread.measure(out);
    if (view) paintSpread(preview.canvas, view, (ctx) => paintFramed(ctx, state, out, view));
  }

  function paintFramed(
    ctx: CanvasRenderingContext2D,
    state: FrameState,
    out: Size,
    { viewport }: StageView,
  ): void {
    // Whole pixels, or the picture shows through at the frame's outer edge.
    const { displayRect } = viewport;
    const dx = Math.round(displayRect.x);
    const dy = Math.round(displayRect.y);
    const dw = Math.round(displayRect.width);
    const dh = Math.round(displayRect.height);

    const inset = frameInsets(state.presetId, source.width, source.height);
    ctx.translate(dx, dy);
    ctx.scale(dw / out.width, dh / out.height);
    ctx.save();
    ctx.translate(inset.left, inset.top);
    ctx.drawImage(source.bitmap, 0, 0, source.width, source.height);
    paintFrame(ctx, state, source.width, source.height);
    ctx.restore();
    later?.paint(ctx);
  }

  repaint();

  const resizeObserver = new ResizeObserver(repaint);
  resizeObserver.observe(preview.container);

  let scheduled = false;
  let destroyed = false;
  function schedule(): void {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      if (!destroyed) repaint();
    });
  }
  const unsubscribeViewport = controller?.subscribe(schedule);

  const stopStickerWatch = later ? onStickerImageReady(schedule) : undefined;
  const unsubscribe = store.subscribe((next) => {
    panel.show(next);
    schedule();
  });

  return {
    destroy() {
      destroyed = true;
      unsubscribe();
      stopStickerWatch?.();
      unsubscribeViewport?.();
      resizeObserver.disconnect();
      spread.remove();
      preview.container.remove();
      panel.destroy();
    },
  };
}
