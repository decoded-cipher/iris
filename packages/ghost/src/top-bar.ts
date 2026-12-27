import {
  computeViewport,
  type SourceImage,
  type ViewportController,
} from '@magicpages/kalotyp-core';
import { icon, STAGE_PADDING_PX } from '@magicpages/kalotyp-ui';

export interface HistoryControls {
  readonly revertButton: HTMLButtonElement;
  readonly container: HTMLDivElement;
  readonly undoButton: HTMLButtonElement;
  readonly redoButton: HTMLButtonElement;
}

export function buildHistoryControls(handlers: {
  onRevert: () => void;
  onUndo: () => void;
  onRedo: () => void;
}): HistoryControls {
  const revertButton = barButton('Revert all changes', icon('revert'), handlers.onRevert);
  revertButton.classList.add('kalotyp-history-revert');

  const container = document.createElement('div');
  container.className = 'kalotyp-history-controls';
  container.setAttribute('role', 'group');
  container.setAttribute('aria-label', 'Edit history');
  const undoButton = barButton('Undo', icon('undo'), handlers.onUndo);
  undoButton.classList.add('kalotyp-history-undo');
  undoButton.title = 'Undo (Ctrl+Z)';
  const redoButton = barButton('Redo', icon('redo'), handlers.onRedo);
  redoButton.classList.add('kalotyp-history-redo');
  redoButton.title = 'Redo (Ctrl+Shift+Z)';
  container.append(undoButton, redoButton);

  for (const button of [revertButton, undoButton, redoButton]) button.disabled = true;
  return { revertButton, container, undoButton, redoButton };
}

export interface ZoomControls {
  readonly container: HTMLDivElement;
  refresh(): void;
  destroy(): void;
}

const ZOOM_STEP = 1.25;

/** Zoom out, current scale (click to fit), zoom in. The scale is screen pixels per image pixel. */
export function buildZoomControls(options: {
  stage: HTMLElement;
  viewport: ViewportController;
  getImage: () => SourceImage | undefined;
}): ZoomControls {
  const { stage, viewport, getImage } = options;

  function zoomBy(factor: number): void {
    const { width, height } = stage.getBoundingClientRect();
    const center = { x: width / 2, y: height / 2 };
    viewport.zoomAt(factor, center, center);
  }

  const container = document.createElement('div');
  container.className = 'kalotyp-zoom-controls';
  container.setAttribute('role', 'group');
  container.setAttribute('aria-label', 'Zoom');
  const zoomOut = barButton('Zoom out', icon('minus'), () => zoomBy(1 / ZOOM_STEP));
  const zoomIn = barButton('Zoom in', icon('plus'), () => zoomBy(ZOOM_STEP));
  const readout = barButton('Fit to screen', '', () => viewport.resetToFit());
  readout.classList.add('kalotyp-zoom-readout');
  container.append(zoomOut, readout, zoomIn);

  function refresh(): void {
    const image = getImage();
    const { width, height } = stage.getBoundingClientRect();
    if (!image || width <= 0 || height <= 0) return;
    const { scale } = computeViewport(
      { width, height, padding: STAGE_PADDING_PX },
      image,
      viewport.getTransform(),
    );
    const percent = `${Math.round(scale * 100)}%`;
    if (readout.textContent === percent) return;
    readout.textContent = percent;
    readout.setAttribute('aria-label', `${percent} zoom, fit to screen`);
  }

  const unsubscribe = viewport.subscribe(refresh);
  const resizeObserver =
    typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(refresh);
  resizeObserver?.observe(stage);

  return {
    container,
    refresh,
    destroy() {
      unsubscribe();
      resizeObserver?.disconnect();
    },
  };
}

function barButton(label: string, html: string, onClick: () => void): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'kalotyp-bar-button';
  button.title = label;
  button.setAttribute('aria-label', label);
  button.innerHTML = html;
  button.addEventListener('click', onClick);
  return button;
}
