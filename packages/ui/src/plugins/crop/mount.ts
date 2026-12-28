import {
  applyPresetByIndex,
  type CropGeometry,
  type CropPreset,
  type CropPresetFilter,
  type CropState,
  clampRectInside,
  createStore,
  cropBounds,
  cropScale,
  type FlipState,
  initialFlipState,
  initialRotateState,
  type LaterEdits,
  mirrorCrop,
  onStickerImageReady,
  type Rect,
  type RotateState,
  rectImageToDisplay,
  rectsEqual,
  type SourceImage,
  type Store,
  scaleRect,
  setCropScale,
  straightenCrop,
  turnCropLeft,
  type UtilityContext,
  type Viewport,
  type ViewportController,
} from 'iris-editor-core';
import { turnPicture } from '../../canvas/motion.js';
import { positionHandles } from '../../canvas/position-handles.js';
import { spaceAround, spreadCanvas } from '../../canvas/preview-canvas.js';
import { renderOverlayCanvas } from '../../canvas/render-overlay.js';
import { buildStageElements } from '../../dom/build-stage.js';
import type { NestedModalHandle } from '../../dom/nested-modal.js';
import { onThemeChange } from '../../dom/on-theme-change.js';
import { reducedMotion } from '../../dom/reveal.js';
import type { Kit } from '../../kit.js';
import { buildCropDialPanel } from './dial-panel.js';
import { bindCropInteractions } from './interaction.js';
import { createCropMover } from './mover.js';
import { openShapePopover } from './shape-popover.js';
import { CROP_TEXT } from './text.js';
import { buildCropToolbar } from './toolbar.js';
import {
  focusedViewport,
  focusFor,
  followCrop,
  isSameView,
  mixRects,
  paintTransformed,
} from './view.js';

export interface MountCropOptions {
  readonly kit: Kit;
  readonly stageHost: HTMLElement;
  readonly utilHost: HTMLElement;
  /** Row above the image. Falls back to `utilHost`. */
  readonly toolbarHost?: HTMLElement;
  readonly source: SourceImage;
  readonly presets: readonly CropPreset[];
  readonly presetFilter: CropPresetFilter | undefined;
  readonly store: Store<CropState>;
  /** Flip, rotate and fill stores. Without the first two the screen keeps its own. */
  readonly geometry?: UtilityContext['geometry'];
  readonly later?: LaterEdits | undefined;
  /** The view always fits the crop here; the wheel and pinches move the picture inside it. */
  readonly viewport?: ViewportController;
  readonly onCommit?: () => void;
}

export interface MountCropHandle {
  destroy(): void;
}

const MOVE_MS = 260;
const JPEG_SPACE = '#ffffff';

/** Mount the crop UI. Expects the store pre-initialised via `initialCropState`. */
export function mountCropUtility(options: MountCropOptions): MountCropHandle {
  const { kit, stageHost, utilHost, source, store, viewport: controller, later } = options;
  const commit = options.onCommit ?? (() => {});
  const flip = options.geometry?.flip ?? createStore<FlipState>(initialFlipState());
  const rotate = options.geometry?.rotate ?? createStore<RotateState>(initialRotateState());

  const fill = options.geometry?.fill;
  const maxFit = kit.choices.upscale ? Number.POSITIVE_INFINITY : 1;

  const stage = buildStageElements(kit);
  stage.handlesLayer.hidden = kit.hides('cropHandles');
  const recenter = document.createElement('button');
  recenter.type = 'button';
  recenter.className = 'iris-recenter';
  recenter.title = kit.text(CROP_TEXT).recenter;
  recenter.setAttribute('aria-label', recenter.title);
  recenter.innerHTML = kit.icon('recenter', { width: 22, height: 22 });
  recenter.hidden = true;
  stage.container.appendChild(recenter);
  stageHost.appendChild(stage.container);
  spreadCanvas(stage.imageCanvas, stageHost);

  // The part of the image fitted to the stage. Dragging a handle leaves it, so the
  // picture holds still; the recentre button moves it back onto the crop.
  let focus: Rect = focusFor(store.get());
  let dragging = false;
  let moving = false;
  let moveCount = 0;
  let destroyed = false;

  const read = (): CropGeometry => ({
    flip: flip.get(),
    rotate: rotate.get(),
    crop: store.get(),
  });
  function write(next: CropGeometry, nextFocus: Rect): void {
    focus = nextFocus;
    flip.update(() => next.flip);
    rotate.update(() => next.rotate);
    store.update(() => next.crop);
  }

  const toolbar = buildCropToolbar({
    kit,
    onRotateLeft: () => {
      const before = viewport.scale;
      const next = turnCropLeft(read());
      write(next, focusFor(next.crop));
      paint();
      turnPicture(stageHost, controller, `rotate(90deg) scale(${before / viewport.scale || 1})`);
      commit();
    },
    onFlip: (axis) => {
      const next = mirrorCrop(read(), axis);
      write(next, focusFor(next.crop));
      paint();
      turnPicture(stageHost, controller, axis === 'horizontal' ? 'scaleX(-1)' : 'scaleY(-1)');
      commit();
    },
    onShape: () => toggleShapePopover(),
  });
  (options.toolbarHost ?? utilHost).appendChild(toolbar.container);

  // Every dial step starts from where the drag began, so rounding never builds up.
  let dialBase: { geometry: CropGeometry; focus: Rect } | undefined;
  const dialStart = (): { geometry: CropGeometry; focus: Rect } => {
    dialBase ??= { geometry: read(), focus };
    return dialBase;
  };
  const panel = buildCropDialPanel({
    kit,
    angle: rotate.get().freeAngle,
    scale: cropScale(store.get()),
    onAngle: (degrees) => {
      const base = dialStart();
      const next = straightenCrop(base.geometry, source, degrees);
      write(next, scaleRect(base.focus, base.geometry.crop.imageSize, next.crop.imageSize));
    },
    onScale: (percent) => {
      const base = dialStart();
      const crop = setCropScale(base.geometry.crop, percent);
      write({ ...base.geometry, crop }, focusFor(crop));
    },
    onCommit: () => {
      dialBase = undefined;
      commit();
    },
  });
  utilHost.appendChild(panel.container);

  let shapePopover: NestedModalHandle | undefined;
  function toggleShapePopover(): void {
    if (shapePopover) {
      shapePopover.close();
      return;
    }
    shapePopover = openShapePopover({
      kit,
      host: utilHost.closest<HTMLElement>('.iris-editor') ?? utilHost,
      anchor: toolbar.shapeButton,
      store,
      presets: options.presets,
      presetFilter: options.presetFilter,
      onPreset: (index) => {
        const crop = applyPresetByIndex(store.get(), index);
        write({ ...read(), crop }, focus);
        moveFocus(focusFor(crop));
        commit();
      },
      onRect: (rect) => {
        store.set({ rect: clampRectInside(rect, cropBounds(store.get())) });
        moveFocus(focusFor(store.get()));
        commit();
      },
      onCrop: (crop) => {
        // A JPEG saves empty space as white, so show it white from the start.
        if (source.mimeType === 'image/jpeg') {
          fill?.update((state) =>
            crop.room || crop.round
              ? { color: state.color ?? JPEG_SPACE }
              : { color: state.color === JPEG_SPACE ? null : state.color },
          );
        }
        write({ ...read(), crop }, focus);
        moveFocus(focusFor(crop));
        commit();
      },
      onClose: () => {
        shapePopover = undefined;
      },
    });
  }

  let viewport: Viewport = { scale: 0, displayRect: { x: 0, y: 0, width: 0, height: 0 } };

  function paint(): void {
    const { width, height } = stage.container.getBoundingClientRect();
    if (width <= 0 || height <= 0) return;
    const size = { width, height };
    const crop = store.get();
    const { rect, imageSize, round } = crop;
    viewport = focusedViewport(size, focus, imageSize, maxFit);
    paintTransformed(
      stage.imageCanvas,
      size,
      spaceAround(stageHost),
      source,
      crop,
      viewport,
      flip.get(),
      rotate.get(),
      fill?.get().color ?? null,
      later,
    );
    if (controller) controller.shown = rectImageToDisplay(rect, viewport);
    renderOverlayCanvas(stage.overlayCanvas, rect, width, height, viewport, round, dragging);
    positionHandles({
      cropRectImage: rect,
      viewport,
      cornerAnchors: stage.cornerAnchors,
      edgeHandles: stage.handles,
    });
    recenter.hidden =
      dragging || moving || isSameView(focus, focusFor(store.get()), viewport.scale);
    recenter.style.left = `${viewport.displayRect.x + (rect.x + rect.width / 2) * viewport.scale}px`;
    recenter.style.top = `${viewport.displayRect.y + (rect.y + rect.height / 2) * viewport.scale}px`;
  }

  let paintScheduled = false;
  function schedulePaint(): void {
    if (paintScheduled) return;
    paintScheduled = true;
    requestAnimationFrame(() => {
      paintScheduled = false;
      if (!destroyed) paint();
    });
  }

  /** Slide the view until `to` fills the stage. */
  function moveFocus(to: Rect): void {
    const from = focus;
    if (reducedMotion(stage.container)) {
      focus = to;
      schedulePaint();
      return;
    }
    const move = ++moveCount;
    const startedAt = performance.now();
    let last = from;
    moving = true;
    const step = (now: number): void => {
      if (move !== moveCount) return;
      // Any other change to the view wins over the animation.
      if (destroyed || focus !== last) {
        moving = false;
        return;
      }
      const t = Math.min(1, Math.max(0, (now - startedAt) / MOVE_MS));
      last = t === 1 ? to : mixRects(from, to, 1 - (1 - t) ** 3);
      focus = last;
      moving = t < 1;
      paint();
      if (moving) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  recenter.addEventListener('click', () => moveFocus(focusFor(store.get())));

  const mover = createCropMover({
    store,
    getViewport() {
      const { width, height } = stage.container.getBoundingClientRect();
      if (dragging || width <= 0 || height <= 0) return undefined;
      return focusedViewport({ width, height }, focus, store.get().imageSize, maxFit);
    },
    change(crop) {
      const { rect } = store.get();
      const keepsShape =
        Math.abs((crop.rect.width * rect.height) / (crop.rect.height * rect.width) - 1) < 1e-6;
      const view = moving ? focusFor(store.get()) : focus;
      write({ ...read(), crop }, keepsShape ? followCrop(view, rect, crop.rect) : focus);
      if (!keepsShape) moveFocus(focusFor(crop));
    },
    // A drag that has begun since then records it all when it ends.
    commit: () => {
      if (!dragging) commit();
    },
  });
  if (controller) controller.mover = mover;

  paint();

  const stopThemeWatch = onThemeChange(stageHost, schedulePaint);
  const resizeObserver = new ResizeObserver(paint);
  resizeObserver.observe(stage.container);
  const unsubscribeFlip = flip.subscribe(schedulePaint);
  const unsubscribeFill = fill?.subscribe(schedulePaint);
  const stopStickerWatch = later ? onStickerImageReady(schedulePaint) : undefined;
  const syncPanel = (): void =>
    panel.sync({ angle: rotate.get().freeAngle, scale: cropScale(store.get()) });
  const unsubscribeRotate = rotate.subscribe(() => {
    syncPanel();
    schedulePaint();
  });
  const unsubscribe = store.subscribe((next, previous) => {
    if (rectsEqual(next.rect, previous.rect)) return;
    syncPanel();
    schedulePaint();
  });

  const interactions = bindCropInteractions(
    {
      stageElement: stage.container,
      handles: stage.handles,
      bodyHitArea: stage.bodyHitArea,
    },
    store,
    {
      getViewport: () => viewport,
      onDragChange: (active) => {
        dragging = active;
        schedulePaint();
      },
      // Dragging the picture slides it under a still frame, so the view follows the crop.
      onTranslate: (dx, dy) => {
        focus = { ...focus, x: focus.x + dx, y: focus.y + dy };
      },
      onCommit: commit,
    },
  );

  return {
    destroy() {
      destroyed = true;
      shapePopover?.close();
      interactions.destroy();
      mover.destroy();
      if (controller) controller.mover = null;
      stopThemeWatch();
      unsubscribe();
      unsubscribeFlip();
      unsubscribeFill?.();
      stopStickerWatch?.();
      unsubscribeRotate();
      resizeObserver.disconnect();
      stage.container.remove();
      stage.imageCanvas.remove();
      toolbar.container.remove();
      panel.container.remove();
    },
  };
}
