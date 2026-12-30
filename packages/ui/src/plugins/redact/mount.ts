/**
 * The Redact screen. Press on the picture to place an area to hide, or drag to draw one;
 * the bar by the selected area says how it is hidden. There is no panel.
 */

import {
  addRegion,
  createCenteredRedactRegion,
  deleteRedactRegion,
  drawingUnit,
  duplicateRedactRegion,
  type LaterEdits,
  mintRegionId,
  onStickerImageReady,
  type Point,
  pointDisplayToImage,
  type RedactRegion,
  type RedactState,
  replaceRedactRegion,
  type SourceImage,
  type Store,
  selectedRedactRegionOf,
  selectRedactRegion,
  type Viewport,
  type ViewportController,
} from 'iris-editor-core';
import { type StageView, spreadPicture } from '../../canvas/picture-spread.js';
import { matchColors } from '../../canvas/preview-canvas.js';
import { listenForKeys, ownsKey } from '../../dom/key-owner.js';
import { keyboardOnly } from '../../dom/keyboard-only.js';
import { clientToElement } from '../../dom/layout-box.js';
import { attachPointerDrag } from '../../dom/pointer-drag.js';
import { buildPositionPopover } from '../../dom/position-popover.js';
import { SELECTION_TEXT } from '../../dom/text.js';
import { fillIn, type Kit } from '../../kit.js';
import { buildRedactCoordInputs } from './coord-inputs.js';
import { buildRedactPress } from './press.js';
import { buildRegionBar } from './region-bar.js';
import { paintRedactImageLayer } from './render.js';
import { buildRedactSelection } from './selection.js';
import { buildRedactStage } from './stage.js';
import { REDACT_TEXT } from './text.js';

export interface MountRedactOptions {
  readonly kit: Kit;
  readonly stageHost: HTMLElement;
  readonly utilHost: HTMLElement;
  readonly source: SourceImage;
  readonly store: Store<RedactState>;
  readonly viewport?: ViewportController;
  readonly later?: LaterEdits | undefined;
  /** `merge` joins this step to the last one with the same name. */
  readonly onCommit?: (merge?: string) => void;
  readonly onAnnounce?: (message: string) => void;
}

export interface MountRedactHandle {
  destroy(): void;
}

export function mountRedactUtility(options: MountRedactOptions): MountRedactHandle {
  const { kit, stageHost, utilHost, source, store, viewport: controller, later } = options;
  const text = kit.text(REDACT_TEXT);
  const words = kit.text(SELECTION_TEXT);
  const commit = options.onCommit ?? (() => {});
  const announce = options.onAnnounce ?? (() => {});
  /** How far a copy sits from its original, and the smallest nudge. */
  const unit = Math.max(1, Math.round(drawingUnit(source)));

  const stage = buildRedactStage(kit);
  matchColors(stage.imageCanvas, source);
  stageHost.appendChild(stage.container);
  const spread = spreadPicture(stageHost, stage.container, [stage.imageCanvas], controller);

  let viewport: Viewport = { scale: 0, displayRect: { x: 0, y: 0, width: 0, height: 0 } };
  let view: StageView | undefined;

  function recomputeViewport(): void {
    view = spread.measure(source, later?.margins);
    if (view) viewport = view.viewport;
  }

  function paintImage(): void {
    if (view) paintRedactImageLayer(stage.imageCanvas, source, store.get().regions, view, later);
  }

  function updateSelection(): void {
    const region = selectedRedactRegionOf(store.get());
    selection.update(region, viewport);
    bar.update(region, viewport);
  }

  function paintAll(): void {
    paintImage();
    updateSelection();
  }

  function toImageSpace(point: { clientX: number; clientY: number }): Point {
    return pointDisplayToImage(
      clientToElement(stage.container, point.clientX, point.clientY),
      viewport,
    );
  }

  const context = { store, toImageSpace, getScale: () => viewport.scale, commit };
  const selection = buildRedactSelection(kit, stage.handlesLayer, context);
  const bar = buildRegionBar({
    kit,
    stage: stage.container,
    store,
    commit,
    onDuplicate: duplicateSelected,
    onDelete: deleteSelected,
    onPosition: (anchor) => positionPopover.open(anchor, true),
    moveFocusOut: () => insertButton.focus({ preventScroll: true }),
  });
  const removeHitDrag = attachPointerDrag(stage.hitArea, buildRedactPress(context));

  function duplicateSelected(): void {
    const { selectedId } = store.get();
    if (selectedId === null) return;
    store.update((current) => duplicateRedactRegion(current, selectedId, 16 * unit));
    commit();
    announce(words.copied);
  }

  function deleteSelected(): void {
    const { selectedId } = store.get();
    if (selectedId === null) return;
    store.update((current) => deleteRedactRegion(current, selectedId));
    commit();
    announce(words.deleted);
  }

  function insertAtCenter(): void {
    const state = store.get();
    const { id, nextRegionNumber } = mintRegionId(state);
    const region = createCenteredRedactRegion({
      imageSize: { width: source.width, height: source.height },
      mode: state.currentMode,
      color: state.currentColor,
      id,
    });
    store.update((current) => ({ ...addRegion(current, region), nextRegionNumber }));
    commit();
    announce(fillIn(words.placed, { name: words.hiddenArea }));
    positionPopover.open(bar.positionButton, true);
  }

  // ----- Without a pointer -----
  const coordInputs = buildRedactCoordInputs({
    kit,
    onRegionChanged: (region: RedactRegion) => {
      store.update((current) => replaceRedactRegion(current, region));
      commit();
    },
  });
  const positionPopover = buildPositionPopover(kit, coordInputs.container);

  const panel = document.createElement('div');
  panel.className = 'iris-redact-panel';
  const insertButton = keyboardOnly(document.createElement('button'));
  insertButton.type = 'button';
  insertButton.classList.add('iris-action');
  insertButton.textContent = text.hide;
  insertButton.setAttribute('aria-description', text.hint);
  insertButton.addEventListener('click', insertAtCenter);
  panel.append(insertButton);
  utilHost.appendChild(panel);
  coordInputs.updateForRegion(selectedRedactRegionOf(store.get()));

  // ----- Initial paint + observers -----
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

  let last = store.get();
  const unsubscribe = store.subscribe((next) => {
    const regionsChanged = next.regions !== last.regions;
    const selectionChanged = next.selectedId !== last.selectedId;
    last = next;
    if (regionsChanged) paintImage();
    if (selectionChanged && next.selectedId === null) positionPopover.close();
    updateSelection();
    if (selectionChanged || regionsChanged) {
      coordInputs.updateForRegion(selectedRedactRegionOf(next));
    }
  });

  // ----- Keyboard handlers -----
  const onKeyDown = (event: KeyboardEvent): void => {
    if (!ownsKey(stage.container, event)) return;
    const target = event.target as Element | null;
    if (isEditableTarget(target) || target?.closest('[data-iris-own-keys]')) return;
    const state = store.get();
    if (event.key === 'Escape') {
      if (state.selectedId !== null) {
        event.preventDefault();
        event.stopPropagation();
        store.update((current) => selectRedactRegion(current, null));
        announce(words.cleared);
      }
      return;
    }
    if (event.key === 'Delete' || event.key === 'Backspace') {
      if (state.selectedId === null) return;
      event.preventDefault();
      deleteSelected();
      return;
    }
    if (event.key.toLowerCase() === 'd' && (event.ctrlKey || event.metaKey)) {
      if (state.selectedId === null || event.shiftKey || event.altKey) return;
      event.preventDefault();
      duplicateSelected();
      return;
    }
    if (
      event.key === 'ArrowUp' ||
      event.key === 'ArrowDown' ||
      event.key === 'ArrowLeft' ||
      event.key === 'ArrowRight'
    ) {
      const selected = selectedRedactRegionOf(state);
      if (!selected) return;
      if (event.ctrlKey || event.altKey || event.metaKey) return;
      // There the arrows move between tools.
      if (target?.closest('[role="tablist"]')) return;
      const step = (event.shiftKey ? 10 : 1) * unit;
      const dx = event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0;
      const dy = event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0;
      event.preventDefault();
      store.update((current) =>
        replaceRedactRegion(current, {
          ...selected,
          x: selected.x + dx,
          y: selected.y + dy,
        }),
      );
      commit(`nudge ${selected.id}`);
    }
  };
  const stopKeys = listenForKeys(onKeyDown);
  const stopStickerWatch = later ? onStickerImageReady(paintImage) : undefined;

  return {
    destroy() {
      stopKeys();
      removeHitDrag();
      stopStickerWatch?.();
      unsubscribe();
      unsubscribeViewport?.();
      resizeObserver.disconnect();
      positionPopover.close();
      coordInputs.destroy();
      selection.destroy();
      spread.remove();
      stage.container.remove();
      panel.remove();
    },
  };
}

function isEditableTarget(target: Element | null): boolean {
  if (!target) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return (target as HTMLElement).isContentEditable === true;
}
