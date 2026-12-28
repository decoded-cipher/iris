/** The Frame screen: a live preview of the framed picture, and its controls. */

import {
  type FramePresetId,
  type FrameState,
  frameInsets,
  frameOutputSize,
  type LaterEdits,
  onStickerImageReady,
  paintFrame,
  type SourceImage,
  type Store,
  setFrameColor,
  setFramePreset,
  setFrameSetting,
  type Viewport,
  type ViewportController,
} from 'iris-editor-core';
import { stageViewport } from '../../canvas/preview-canvas.js';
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

  const previewContainer = document.createElement('div');
  previewContainer.className = 'iris-stage-container iris-frame-preview-container';
  const previewCanvas = document.createElement('canvas');
  previewCanvas.className = 'iris-stage-image iris-frame-preview-canvas';
  previewCanvas.setAttribute('aria-hidden', 'true');
  previewContainer.appendChild(previewCanvas);
  stageHost.appendChild(previewContainer);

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

  let viewport: Viewport = { scale: 0, displayRect: { x: 0, y: 0, width: 0, height: 0 } };

  function recomputeViewport(): void {
    const rect = previewContainer.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    // Fit the frame too: Polaroid is larger than the picture.
    const state = store.get();
    const out = frameOutputSize(state.presetId, source.width, source.height);
    viewport = stageViewport(rect, out, controller);
  }

  function repaint(): void {
    const rect = previewContainer.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const dpr = Math.max(1, window.devicePixelRatio || 1);
    const targetW = Math.max(1, Math.round(rect.width * dpr));
    const targetH = Math.max(1, Math.round(rect.height * dpr));
    if (previewCanvas.width !== targetW) previewCanvas.width = targetW;
    if (previewCanvas.height !== targetH) previewCanvas.height = targetH;
    previewCanvas.style.width = `${rect.width}px`;
    previewCanvas.style.height = `${rect.height}px`;
    const ctx = previewCanvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, rect.width, rect.height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const state = store.get();
    const out = frameOutputSize(state.presetId, source.width, source.height);
    // Whole pixels, or the picture shows through at the frame's outer edge.
    const { displayRect } = viewport;
    const dx = Math.round(displayRect.x);
    const dy = Math.round(displayRect.y);
    const dw = Math.round(displayRect.width);
    const dh = Math.round(displayRect.height);

    const inset = frameInsets(state.presetId, source.width, source.height);
    ctx.save();
    ctx.translate(dx, dy);
    ctx.scale(dw / out.width, dh / out.height);
    ctx.save();
    ctx.translate(inset.left, inset.top);
    ctx.drawImage(source.bitmap, 0, 0, source.width, source.height);
    paintFrame(ctx, state, source.width, source.height);
    ctx.restore();
    later?.paint(ctx);
    ctx.restore();
  }

  recomputeViewport();
  repaint();

  const resizeObserver = new ResizeObserver(() => {
    recomputeViewport();
    repaint();
  });
  resizeObserver.observe(previewContainer);

  let scheduled = false;
  let destroyed = false;
  function schedule(): void {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      if (destroyed) return;
      recomputeViewport();
      repaint();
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
      previewContainer.remove();
      panel.destroy();
    },
  };
}
