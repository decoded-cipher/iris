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
import { matchColors, spaceAround, spreadCanvas } from '../../canvas/preview-canvas.js';
import { renderOverlayCanvas } from '../../canvas/render-overlay.js';
import { buildStageElements } from '../../dom/build-stage.js';
import { layoutSize } from '../../dom/layout-box.js';
import type { NestedModalHandle } from '../../dom/nested-modal.js';
import { onThemeChange } from '../../dom/on-theme-change.js';
import type { Kit } from '../../kit.js';
import { openBoundaryPopover } from './boundary-popover.js';
import { buildCropDialPanel } from './dial-panel.js';
import { createCropFocus } from './focus.js';
import { createGlide } from './glide.js';
import { bindCropInteractions } from './interaction.js';
import { createCropMover } from './mover.js';
import { openShapePopover } from './shape-popover.js';
import { CROP_TEXT } from './text.js';
import { buildCropToolbar } from './toolbar.js';
import { focusedViewport, followCrop, paintTransformed } from './view.js';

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

const JPEG_SPACE = '#ffffff';

/** Mount the crop UI. Expects the store pre-initialised via `initialCropState`. */
export function mountCropUtility(options: MountCropOptions): MountCropHandle {
  const { kit, stageHost, utilHost, source, store, viewport: controller, later } = options;
  const commit = options.onCommit ?? (() => {});
  const flip = options.geometry?.flip ?? createStore<FlipState>(initialFlipState());
  const rotate = options.geometry?.rotate ?? createStore<RotateState>(initialRotateState());

  const fill = options.geometry?.fill;
  const { choices } = kit;
  const movesFrame = choices.crop.drag === 'frame';
  const maxFit = choices.upscale ? Number.POSITIVE_INFINITY : 1;

  const stage = buildStageElements(kit);
  matchColors(stage.imageCanvas, source);
  stage.handlesLayer.hidden = kit.hides('cropHandles');
  stage.handlesLayer.dataset.corners = choices.crop.corners;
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

  let viewport: Viewport = { scale: 0, displayRect: { x: 0, y: 0, width: 0, height: 0 } };
  // Dragging a handle leaves it, so the picture holds still; the recentre button moves it
  // back onto the crop.
  const focus = createCropFocus({
    element: stage.container,
    store,
    choices: choices.crop,
    getScale: () => viewport.scale,
    paint,
  });
  let dragging = false;
  let destroyed = false;

  const read = (): CropGeometry => ({
    flip: flip.get(),
    rotate: rotate.get(),
    crop: store.get(),
  });
  function write(next: CropGeometry, nextFocus: Rect): void {
    focus.set(nextFocus);
    flip.update(() => next.flip);
    rotate.update(() => next.rotate);
    store.update(() => next.crop);
  }

  const toolbar = buildCropToolbar({
    kit,
    onRotateLeft: () => {
      hold();
      const before = viewport.scale;
      const next = turnCropLeft(read());
      write(next, focus.placeFor(next.crop));
      paint();
      turnPicture(stageHost, controller, `rotate(90deg) scale(${before / viewport.scale || 1})`);
      commit();
    },
    onFlip: (axis) => {
      hold();
      const next = mirrorCrop(read(), axis);
      write(next, focus.placeFor(next.crop));
      paint();
      turnPicture(stageHost, controller, axis === 'horizontal' ? 'scaleX(-1)' : 'scaleY(-1)');
      commit();
    },
    onShape: () => togglePopover('shape'),
    onBoundary: () => togglePopover('boundary'),
  });
  (options.toolbarHost ?? utilHost).appendChild(toolbar.container);

  // Every dial step starts from where the drag began, so rounding never builds up.
  let dialBase: { geometry: CropGeometry; focus: Rect } | undefined;
  const dialStart = (): { geometry: CropGeometry; focus: Rect } => {
    if (!dialBase) {
      hold();
      dialBase = { geometry: read(), focus: focus.now };
    }
    return dialBase;
  };
  const panel = buildCropDialPanel({
    kit,
    angle: rotate.get().freeAngle,
    scale: cropScale(store.get()),
    size: store.get().rect,
    onAngle: (degrees) => {
      const base = dialStart();
      const next = straightenCrop(base.geometry, source, degrees);
      write(
        next,
        movesFrame
          ? focus.placeFor(next.crop)
          : scaleRect(base.focus, base.geometry.crop.imageSize, next.crop.imageSize),
      );
    },
    onScale: (percent) => {
      const base = dialStart();
      const crop = setCropScale(base.geometry.crop, percent);
      write({ ...base.geometry, crop }, focus.placeFor(crop));
    },
    onCommit: () => {
      dialBase = undefined;
      focus.settle();
      commit();
    },
  });
  utilHost.appendChild(panel.container);

  /** A change made in a pop-up: the view slides to the new crop. */
  function putCrop(crop: CropState): void {
    write({ ...read(), crop }, focus.now);
    focus.slideTo(focus.placeFor(crop));
    commit();
  }

  function putLimits(crop: CropState): void {
    // A JPEG saves empty space as white, so show it white from the start.
    if (source.mimeType === 'image/jpeg') {
      fill?.update((state) =>
        crop.room || crop.round
          ? { color: state.color ?? JPEG_SPACE }
          : { color: state.color === JPEG_SPACE ? null : state.color },
      );
    }
    putCrop(crop);
  }

  let popover: NestedModalHandle | undefined;
  function togglePopover(kind: 'shape' | 'boundary'): void {
    if (popover) {
      popover.close();
      return;
    }
    const shared = {
      kit,
      host: utilHost.closest<HTMLElement>('.iris-editor') ?? utilHost,
      store,
      onCrop: putLimits,
      onClose: () => {
        popover = undefined;
      },
    };
    popover =
      kind === 'boundary'
        ? openBoundaryPopover({ ...shared, anchor: toolbar.boundaryButton })
        : openShapePopover({
            ...shared,
            anchor: toolbar.shapeButton,
            presets: options.presets,
            presetFilter: options.presetFilter,
            onPreset: (index) => putCrop(applyPresetByIndex(store.get(), index)),
            onRect(rect) {
              const crop = store.get();
              putCrop({ ...crop, rect: clampRectInside(rect, cropBounds(crop)) });
            },
          });
  }

  function paint(): void {
    const { width, height } = layoutSize(stage.container);
    if (destroyed || width <= 0 || height <= 0) return;
    const size = { width, height };
    const crop = store.get();
    const { rect, imageSize, round } = crop;
    viewport = focusedViewport(size, focus.now, imageSize, maxFit);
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
    recenter.hidden = dragging || !focus.isAway;
    recenter.style.left = `${viewport.displayRect.x + (rect.x + rect.width / 2) * viewport.scale}px`;
    recenter.style.top = `${viewport.displayRect.y + (rect.y + rect.height / 2) * viewport.scale}px`;
  }

  let paintScheduled = false;
  function schedulePaint(): void {
    if (paintScheduled) return;
    paintScheduled = true;
    requestAnimationFrame(() => {
      paintScheduled = false;
      paint();
    });
  }

  recenter.addEventListener('click', () => focus.slideTo(focus.placeFor(store.get())));

  const mover = createCropMover({
    store,
    movesFrame,
    getViewport() {
      const { width, height } = layoutSize(stage.container);
      if (dragging || width <= 0 || height <= 0) return undefined;
      return focusedViewport({ width, height }, focus.now, store.get().imageSize, maxFit);
    },
    change(crop) {
      const { rect } = store.get();
      const keepsShape =
        Math.abs((crop.rect.width * rect.height) / (crop.rect.height * rect.width) - 1) < 1e-6;
      const { now, isSliding } = focus;
      if (movesFrame) write({ ...read(), crop }, focus.placeFor(crop));
      else if (keepsShape) {
        const view = isSliding ? focus.placeFor(store.get()) : now;
        write({ ...read(), crop }, followCrop(view, rect, crop.rect));
      } else {
        write({ ...read(), crop }, now);
        focus.slideTo(focus.placeFor(crop));
      }
    },
    // A drag or a turn of a dial that has begun since then records it all when it ends.
    commit: () => {
      if (!dragging && !dialBase) commit();
    },
  });
  if (controller) controller.mover = mover;

  const glide = createGlide({
    element: stage.container,
    moveBy: mover.panBy,
    onEnd() {
      // A drag that stopped it goes by what is on the stage.
      paint();
      focus.settle();
      commit();
    },
  });
  /** Stop what moves by itself. */
  function hold(): void {
    glide.stop();
    focus.hold();
  }

  paint();

  const stopThemeWatch = onThemeChange(stageHost, schedulePaint);
  const resizeObserver = new ResizeObserver(paint);
  resizeObserver.observe(stage.container);
  const unsubscribeFlip = flip.subscribe(schedulePaint);
  const unsubscribeFill = fill?.subscribe(schedulePaint);
  const stopStickerWatch = later ? onStickerImageReady(schedulePaint) : undefined;
  const syncPanel = (): void =>
    panel.sync({
      angle: rotate.get().freeAngle,
      scale: cropScale(store.get()),
      size: store.get().rect,
    });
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
      movesFrame,
      onDragChange: (active) => {
        if (active) hold();
        else focus.settle();
        dragging = active;
        schedulePaint();
      },
      // Dragging the picture slides it under a still frame, so the view follows the crop.
      onTranslate: (dx, dy) => {
        const { x, y, width, height } = focus.now;
        if (!movesFrame) focus.set({ x: x + dx, y: y + dy, width, height });
      },
      onCommit(speed) {
        // The glide does the rest when it ends.
        if (speed && glide.start(speed)) focus.hold();
        else commit();
      },
    },
  );

  return {
    destroy() {
      destroyed = true;
      hold();
      popover?.close();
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
