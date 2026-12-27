/**
 * The Frame screen: a strip of presets in Ghost's `frameOptions` order, a
 * colour picker, and a live preview of the framed picture.
 */

import {
  FRAME_PRESETS,
  type FramePreset,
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
  type Viewport,
  type ViewportController,
} from 'inovus-iris-core';
import { stageViewport } from '../../canvas/preview-canvas.js';
import { expandHex, parseHex } from '../../dom/hex.js';
import { revealIn } from '../../dom/reveal.js';

export interface MountFrameOptions {
  readonly stageHost: HTMLElement;
  readonly utilHost: HTMLElement;
  readonly source: SourceImage;
  readonly store: Store<FrameState>;
  readonly viewport?: ViewportController | undefined;
  readonly later?: LaterEdits | undefined;
  /**
   * Optional locale callbacks Ghost passes via `frameOptions[i][1]`.
   * The factory wires this from the Ghost adapter; the playground
   * passes nothing and the strip falls back to the preset's default
   * label.
   */
  readonly labels?: Partial<Record<FramePresetId, string>> | undefined;
  readonly onCommit?: (() => void) | undefined;
}

export interface MountFrameHandle {
  destroy(): void;
}

export function mountFrameUtility(options: MountFrameOptions): MountFrameHandle {
  const { stageHost, utilHost, source, store, viewport: controller, later } = options;
  const commit = options.onCommit ?? (() => {});

  // Stage: a preview canvas the same shape the finetune/filter
  // plugins use. We render the upstream image + frame composite at
  // every paint.
  const previewContainer = document.createElement('div');
  previewContainer.className = 'iris-stage-container iris-frame-preview-container';
  const previewCanvas = document.createElement('canvas');
  previewCanvas.className = 'iris-stage-image iris-frame-preview-canvas';
  previewCanvas.setAttribute('aria-hidden', 'true');
  previewContainer.appendChild(previewCanvas);
  stageHost.appendChild(previewContainer);

  // Build the strip + colour picker.
  const initialState = store.get();
  const stripContainer = document.createElement('div');
  stripContainer.className = 'iris-frame-panel';

  const strip = buildFrameStrip({
    presets: FRAME_PRESETS,
    initialActiveId: initialState.presetId,
    labels: options.labels,
    source,
    initialState,
    onPresetClick: (preset) => {
      store.update((current) => setFramePreset(current, preset.id));
      commit();
    },
  });

  const colorRow = buildColourRow({
    initialColor: initialState.color,
    initialPresetId: initialState.presetId,
    onColorChange: (color) => {
      store.update((current) => setFrameColor(current, color));
      commit();
    },
  });
  stripContainer.append(strip.container, colorRow.container);

  utilHost.appendChild(stripContainer);
  strip.revealActive();

  let viewport: Viewport = { scale: 0, displayRect: { x: 0, y: 0, width: 0, height: 0 } };

  function recomputeViewport(): void {
    const rect = previewContainer.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    // The frame plugin's preview accounts for the *output* dimensions
    // (which differ from the source for Polaroid). Compute the
    // viewport against the frame's output dims so the framed
    // composite letterboxes correctly inside the stage.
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
    strip.setActive(next.presetId);
    colorRow.setColor(next.color);
    colorRow.setEnabled(next.presetId !== 'none');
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
      stripContainer.remove();
    },
  };
}

interface FrameStripOptions {
  readonly presets: readonly FramePreset[];
  readonly initialActiveId: FramePresetId;
  readonly labels?: Partial<Record<FramePresetId, string>> | undefined;
  readonly source: SourceImage;
  readonly initialState: FrameState;
  onPresetClick(preset: FramePreset): void;
}

interface FrameStrip {
  readonly container: HTMLDivElement;
  setActive(id: FramePresetId): void;
  /** Scroll the active frame into view. */
  revealActive(): void;
}

function buildFrameStrip(options: FrameStripOptions): FrameStrip {
  const container = document.createElement('div');
  container.className = 'iris-frame-strip-wrap';
  container.setAttribute('role', 'radiogroup');
  container.setAttribute('aria-label', 'Frame presets');

  const list = document.createElement('div');
  list.className = 'iris-frame-strip';
  container.appendChild(list);

  const buttons = new Map<FramePresetId, HTMLButtonElement>();
  for (const preset of options.presets) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'iris-frame-thumb';
    button.dataset.presetId = preset.id;
    button.setAttribute('role', 'radio');
    button.setAttribute('aria-checked', 'false');
    const label = options.labels?.[preset.id] ?? preset.label;
    button.setAttribute('aria-label', `${label} frame`);
    button.title = label;

    const thumbWrap = document.createElement('span');
    thumbWrap.className = 'iris-frame-thumb-image';
    const { color } = setFramePreset(options.initialState, preset.id);
    const canvas = renderFrameThumbnail(preset, options.source, color);
    canvas.classList.add('iris-frame-thumb-canvas');
    thumbWrap.appendChild(canvas);

    const activeBadge = document.createElement('span');
    activeBadge.className = 'iris-frame-thumb-check';
    activeBadge.setAttribute('aria-hidden', 'true');
    activeBadge.innerHTML = '✓';
    thumbWrap.appendChild(activeBadge);

    const labelEl = document.createElement('span');
    labelEl.className = 'iris-frame-thumb-label';
    labelEl.textContent = label;

    button.appendChild(thumbWrap);
    button.appendChild(labelEl);
    button.addEventListener('click', () => options.onPresetClick(preset));

    list.appendChild(button);
    buttons.set(preset.id, button);
  }

  function setActive(id: FramePresetId): void {
    for (const [presetId, button] of buttons) {
      const isActive = presetId === id;
      button.setAttribute('aria-checked', isActive ? 'true' : 'false');
      button.classList.toggle('iris-frame-thumb--active', isActive);
    }
  }

  setActive(options.initialActiveId);

  function revealActive(): void {
    const active = list.querySelector<HTMLElement>('[aria-checked="true"]');
    if (active) revealIn(list, active, 'auto');
  }

  return { container, setActive, revealActive };
}

interface ColourRowOptions {
  readonly initialColor: string;
  readonly initialPresetId: FramePresetId;
  onColorChange(color: string): void;
}

interface ColourRow {
  readonly container: HTMLDivElement;
  setColor(color: string): void;
  setEnabled(enabled: boolean): void;
}

function buildColourRow(options: ColourRowOptions): ColourRow {
  const container = document.createElement('div');
  container.className = 'iris-frame-color-row';

  const label = document.createElement('span');
  label.className = 'iris-frame-color-label';
  label.textContent = 'Colour';

  const colorInput = document.createElement('input');
  colorInput.type = 'color';
  colorInput.className = 'iris-frame-color';
  colorInput.value = expandHex(options.initialColor);
  colorInput.setAttribute('aria-label', 'Frame colour (visual picker)');
  colorInput.addEventListener('change', () => options.onColorChange(colorInput.value));

  const hexInput = document.createElement('input');
  hexInput.type = 'text';
  hexInput.className = 'iris-frame-hex';
  hexInput.value = expandHex(options.initialColor);
  hexInput.maxLength = 7;
  hexInput.spellcheck = false;
  hexInput.autocomplete = 'off';
  hexInput.setAttribute('aria-label', 'Frame colour hex code');
  hexInput.setAttribute('placeholder', '#000000');
  hexInput.addEventListener('change', () => {
    const value = hexInput.value.trim();
    const normalised = parseHex(value);
    if (normalised) {
      hexInput.value = normalised;
      options.onColorChange(normalised);
    } else {
      hexInput.value = colorInput.value;
    }
  });

  container.appendChild(label);
  container.appendChild(colorInput);
  container.appendChild(hexInput);

  // None has no colour; CSS hides the row while its inputs are disabled.
  function setEnabled(enabled: boolean): void {
    colorInput.disabled = !enabled;
    hexInput.disabled = !enabled;
  }
  function setColor(color: string): void {
    const target = expandHex(color);
    if (colorInput.value !== target) colorInput.value = target;
    if (hexInput.value.toLowerCase() !== target.toLowerCase()) hexInput.value = target;
  }
  setEnabled(options.initialPresetId !== 'none');

  return { container, setColor, setEnabled };
}

/** The picture in a frame, fitted to 80×60 so every row of the strip is as tall. */
function renderFrameThumbnail(
  preset: FramePreset,
  source: SourceImage,
  color: string,
): HTMLCanvasElement {
  const max = { width: 80, height: 60 };
  const out = frameOutputSize(preset.id, source.width, source.height);
  const ratio = Math.min(max.width / out.width, max.height / out.height);
  const w = Math.max(1, Math.floor(out.width * ratio));
  const h = Math.max(1, Math.floor(out.height * ratio));
  const dpr = Math.max(1, window.devicePixelRatio || 1);

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w * dpr));
  canvas.height = Math.max(1, Math.round(h * dpr));
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const { left, top } = frameInsets(preset.id, source.width, source.height);
  ctx.scale(w / out.width, h / out.height);
  ctx.translate(left, top);
  ctx.drawImage(source.bitmap, 0, 0, source.width, source.height);
  paintFrame(ctx, { presetId: preset.id, color }, source.width, source.height);

  return canvas;
}
