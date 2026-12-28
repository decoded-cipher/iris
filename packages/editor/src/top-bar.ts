import { computeViewport, type Size, type ViewportController } from 'iris-editor-core';
import { EDITOR_TEXT, fillIn, type Kit, stagePadding } from 'iris-editor-ui';

export interface HistoryControls {
  readonly revertButton: HTMLButtonElement;
  readonly container: HTMLDivElement;
  readonly undoButton: HTMLButtonElement;
  readonly redoButton: HTMLButtonElement;
}

export function buildHistoryControls(
  kit: Kit,
  handlers: {
    onRevert: () => void;
    onUndo: () => void;
    onRedo: () => void;
  },
): HistoryControls {
  const text = kit.text(EDITOR_TEXT);
  const revertButton = barButton(text.revert, kit.icon('revert'), handlers.onRevert);
  revertButton.classList.add('iris-history-revert');

  const container = document.createElement('div');
  container.className = 'iris-bar-group iris-history-controls';
  container.setAttribute('role', 'group');
  container.setAttribute('aria-label', text.history);
  const undoButton = barButton(text.undo, kit.icon('undo'), handlers.onUndo);
  undoButton.classList.add('iris-history-undo');
  undoButton.title = text.undoHint;
  const redoButton = barButton(text.redo, kit.icon('redo'), handlers.onRedo);
  redoButton.classList.add('iris-history-redo');
  redoButton.title = text.redoHint;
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
export function buildZoomControls(
  kit: Kit,
  options: {
    stage: HTMLElement;
    viewport: ViewportController;
    /** Size of the picture on the stage, in its own pixels. */
    getImage: () => Size | undefined;
  },
): ZoomControls {
  const { stage, viewport, getImage } = options;
  const text = kit.text(EDITOR_TEXT);

  function zoomBy(factor: number): void {
    const { width, height } = stage.getBoundingClientRect();
    const center = { x: width / 2, y: height / 2 };
    viewport.zoomAt(factor, center, center);
  }

  const container = document.createElement('div');
  container.className = 'iris-bar-group iris-zoom-controls';
  container.setAttribute('role', 'group');
  container.setAttribute('aria-label', text.zoom);
  const zoomOut = barButton(text.zoomOut, kit.icon('minus'), () => zoomBy(1 / ZOOM_STEP));
  const zoomIn = barButton(text.zoomIn, kit.icon('plus'), () => zoomBy(ZOOM_STEP));
  const readout = barButton(text.zoomToFit, '', () => viewport.resetToFit());
  readout.classList.add('iris-zoom-readout');
  container.append(zoomOut, readout, zoomIn);

  function refresh(): void {
    const image = getImage();
    const { width, height } = stage.getBoundingClientRect();
    if (!image || width <= 0 || height <= 0) return;
    const { scale } = computeViewport(
      { width, height, padding: stagePadding({ width, height }), maxFit: viewport.maxFit },
      image,
      viewport.getTransform(),
    );
    const percent = `${Math.round(scale * 100)}%`;
    if (readout.textContent === percent) return;
    readout.textContent = percent;
    readout.setAttribute('aria-label', fillIn(text.zoomLevel, { percent }));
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
  button.className = 'iris-bar-button';
  button.title = label;
  button.setAttribute('aria-label', label);
  button.innerHTML = html;
  button.addEventListener('click', onClick);
  return button;
}
