/**
 * Sticker tab. Edits the annotate store (stickers and emoji are annotate
 * shapes), reusing the annotate stage, selection handles, coordinate inputs
 * and keyboard handling. The canvas works like annotate's Select tool; placing happens
 * from the library panel or the emoji picker.
 */

import {
  type AnnotateState,
  addShape,
  createCenteredEmoji,
  createCenteredSticker,
  type LaterEdits,
  mintShapeId,
  onStickerImageReady,
  type Point,
  pointDisplayToImage,
  replaceShape,
  type Shape,
  type SourceImage,
  type Store,
  selectedShapeOf,
  selectedShapesOf,
  type UtilityHandle,
  type Viewport,
  type ViewportController,
} from 'iris-editor-core';
import { type StageView, spreadPicture } from '../../canvas/picture-spread.js';
import { matchColors } from '../../canvas/preview-canvas.js';
import { clientToElement } from '../../dom/layout-box.js';
import { attachPointerDrag } from '../../dom/pointer-drag.js';
import { buildPositionPopover } from '../../dom/position-popover.js';
import { SELECTION_TEXT } from '../../dom/text.js';
import { fillIn, type Kit } from '../../kit.js';
import { buildCoordInputs } from '../annotate/coord-inputs.js';
import { startMarqueeGesture } from '../annotate/marquee.js';
import { startPicking } from '../annotate/pick.js';
import { paintImageLayer, paintMarqueeLayer, paintShapesLayer } from '../annotate/render.js';
import { buildSelectionLayer } from '../annotate/selection.js';
import { attachShapeKeyboard } from '../annotate/shape-keyboard.js';
import { buildShapeToolbar } from '../annotate/shape-toolbar.js';
import { buildSnapping } from '../annotate/snapping.js';
import { buildAnnotateStage } from '../annotate/stage.js';
import { buildPictureTaker } from '../annotate/take-picture.js';
import type { ToolGestureContext } from '../annotate/tools.js';
import type { LibrarySticker } from './assets.js';
import type { EmojiPickerHandle } from './emoji-picker.js';
import type { StickerLibrary } from './library.js';
import { buildStickerPanel } from './panel.js';
import { STICKER_TEXT } from './text.js';

// Loaded with the screen, as it holds the artwork.
export { createStickerLibrary } from './library.js';

export interface MountStickerOptions {
  readonly kit: Kit;
  readonly stageHost: HTMLElement;
  readonly utilHost: HTMLElement;
  readonly source: SourceImage;
  readonly store: Store<AnnotateState>;
  readonly library: StickerLibrary;
  readonly viewport?: ViewportController;
  readonly later?: LaterEdits | undefined;
  /** `merge` joins this step to the last one with the same name. */
  readonly onCommit?: (merge?: string) => void;
  readonly onAnnounce?: (message: string) => void;
}

export function mountStickerUtility(options: MountStickerOptions): UtilityHandle {
  const { kit, stageHost, utilHost, source, store, library, viewport: controller } = options;
  const words = kit.text(STICKER_TEXT);
  const commit = options.onCommit ?? (() => {});
  const announce = options.onAnnounce ?? (() => {});
  const imageSize = { width: source.width, height: source.height };

  const stage = buildAnnotateStage(kit);
  // For its cursor.
  stage.container.dataset.tool = 'select';
  stageHost.appendChild(stage.container);
  const { imageCanvas, shapesCanvas, liveCanvas } = stage;
  const canvases = [imageCanvas, shapesCanvas, liveCanvas];
  matchColors(imageCanvas, source);
  const spread = spreadPicture(stageHost, stage.container, canvases, controller);

  let viewport: Viewport = { scale: 0, displayRect: { x: 0, y: 0, width: 0, height: 0 } };
  let view: StageView | undefined;

  function recomputeViewport(): void {
    view = spread.measure(imageSize);
    if (view) viewport = view.viewport;
  }

  function paintShapes(): void {
    if (view) paintShapesLayer(shapesCanvas, source, store.get().shapes, view, options.later);
  }

  function paintAll(): void {
    if (view) paintImageLayer(imageCanvas, source, view);
    paintShapes();
    updateSelection(store.get());
  }

  function toImageSpace(point: { clientX: number; clientY: number }): Point {
    return pointDisplayToImage(
      clientToElement(stage.container, point.clientX, point.clientY),
      viewport,
    );
  }

  const toolContext: ToolGestureContext = {
    store,
    toImageSpace,
    // Nothing is drawn on this tab.
    setLiveShape: () => {},
    commit,
    getScale: () => viewport.scale,
    snap: kit.choices.annotate.snap
      ? buildSnapping({ stage: stage.container, store, getViewport: () => viewport })
      : undefined,
  };

  const selectionLayer = buildSelectionLayer(kit, stage.handlesLayer, toolContext, () =>
    updateSelection(store.get()),
  );
  const shapeToolbar = buildShapeToolbar({
    kit,
    stage: stage.container,
    store,
    commit,
    announce,
    onPosition: (anchor) => positionPopover.open(anchor, true),
    moveFocusOut: () => panel.focusActiveSet(),
  });

  function updateSelection(state: AnnotateState): void {
    const shapes = selectedShapesOf(state);
    shapeToolbar.update(shapes, selectionLayer.update(shapes, viewport));
  }

  const removeHitDrag = attachPointerDrag(
    stage.hitArea,
    (event) =>
      startPicking(toolContext, event, { takesAny: true }) ??
      startMarqueeGesture(toolContext, event, (marquee) => {
        if (view) paintMarqueeLayer(liveCanvas, marquee, view);
      }),
  );

  const coordInputs = buildCoordInputs({
    kit,
    unit: store.get().unit ?? 1,
    onShapeChanged: (shape) => {
      store.update((current) => replaceShape(current, shape));
      commit();
    },
  });
  const positionPopover = buildPositionPopover(kit, coordInputs.container);

  function addCentred(create: (id: string) => Shape, name: string): void {
    store.update((current) => {
      const { id, nextShapeNumber } = mintShapeId(current);
      return { ...addShape(current, create(id)), nextShapeNumber };
    });
    commit();
    announce(fillIn(kit.text(SELECTION_TEXT).placed, { name }));
  }

  function place(sticker: LibrarySticker): void {
    addCentred(
      (id) => createCenteredSticker(sticker, { imageSize, id }),
      fillIn(words.placedSticker, { name: sticker.label }),
    );
  }

  function placeEmoji(char: string): void {
    addCentred(
      (id) => createCenteredEmoji(char, { imageSize, id }),
      fillIn(words.placedEmoji, { emoji: char }),
    );
  }

  let emojiPicker: EmojiPickerHandle | undefined;

  /** The full list is only loaded once somebody asks for it: it is larger than any tool. */
  async function openEmojiPicker(): Promise<void> {
    if (!emojiPicker) {
      panel.setNotice(null);
      panel.setEmojiBusy(true);
      try {
        const { buildEmojiPicker, readEmojiGroups } = await import('./emoji-picker.js');
        const groups = await readEmojiGroups();
        if (disposed) return;
        emojiPicker ??= buildEmojiPicker({
          kit,
          groups,
          host: stage.container,
          onSelect: (char) => {
            closeEmojiPicker();
            placeEmoji(char);
          },
          onClose: closeEmojiPicker,
        });
      } catch {
        if (disposed) return;
        const problem = words.emojiNotLoaded;
        panel.setNotice(problem);
        announce(problem);
        return;
      } finally {
        panel.setEmojiBusy(false);
      }
      // Another set was chosen meanwhile.
      if (library.set !== 'emoji') return;
    }
    emojiPicker.show();
  }

  function closeEmojiPicker(): void {
    emojiPicker?.hide();
    // Its focus would be lost with the hidden picker.
    panel.focusEmojiTile();
  }

  const panel = buildStickerPanel({
    kit,
    initialSet: library.set,
    initialVariant: library.variant,
    stickersFor: (set, variant) => library.stickersFor(set, variant),
    onPick: place,
    onPickEmoji: placeEmoji,
    onChooseEmoji: () => void openEmojiPicker(),
    onUpload: (file) => {
      panel.setBusy(true);
      panel.setNotice(null);
      void library.upload(file).then((result) => {
        // The library notifies the panel on screen (see `subscribe` below);
        // if the user left the tab meanwhile, this panel is gone and only the
        // announcement still matters.
        announce(result.message);
        if (disposed) return;
        panel.setBusy(false);
        if (result.sticker) place(result.sticker);
        // Problems stay on screen; a plain success only needs the announcement.
        panel.setNotice(result.status === 'saved' ? null : result.message);
      });
    },
    onRemoveCustom: (sticker) => {
      const result = library.remove(sticker);
      panel.setNotice(result.status === 'saved' ? null : result.message);
      announce(result.message);
    },
    onSetChange: (set) => {
      library.set = set;
      emojiPicker?.hide();
    },
    onVariantChange: (variant) => {
      library.variant = variant;
    },
  });
  let disposed = false;
  const unsubscribeLibrary = library.subscribe(() => panel.refresh());
  utilHost.appendChild(panel.container);
  coordInputs.updateForShape(selectedShapeOf(store.get()));

  recomputeViewport();
  paintAll();

  const resizeObserver = new ResizeObserver(() => {
    recomputeViewport();
    paintAll();
  });
  resizeObserver.observe(stage.container);

  let viewportRafScheduled = false;
  const unsubscribeViewport = controller?.subscribe(() => {
    if (viewportRafScheduled) return;
    viewportRafScheduled = true;
    requestAnimationFrame(() => {
      viewportRafScheduled = false;
      recomputeViewport();
      paintAll();
    });
  });

  let lastShapes = store.get().shapes;
  let lastSelected = store.get().selectedIds;
  const unsubscribe = store.subscribe((next) => {
    const shapesChanged = next.shapes !== lastShapes;
    const selectionChanged = next.selectedIds !== lastSelected;
    if (shapesChanged) {
      lastShapes = next.shapes;
      paintShapes();
    }
    if (selectionChanged) {
      lastSelected = next.selectedIds;
      if (!selectedShapeOf(next)) positionPopover.close();
    }
    updateSelection(next);
    if (selectionChanged || shapesChanged) coordInputs.updateForShape(selectedShapeOf(next));
  });

  const detachKeyboard = attachShapeKeyboard({
    kit,
    stage: stage.container,
    store,
    commit,
    announce,
  });
  const stopStickerWatch = onStickerImageReady(paintShapes);

  return {
    takePicture: buildPictureTaker({ kit, store, toImageSpace, commit, announce }),
    destroy() {
      disposed = true;
      unsubscribeLibrary();
      detachKeyboard();
      stopStickerWatch();
      removeHitDrag();
      unsubscribe();
      unsubscribeViewport?.();
      resizeObserver.disconnect();
      positionPopover.close();
      panel.closePopovers();
      coordInputs.destroy();
      emojiPicker?.destroy();
      shapeToolbar.destroy();
      selectionLayer.destroy();
      spread.remove();
      stage.container.remove();
      panel.container.remove();
    },
  };
}
