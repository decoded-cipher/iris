import type { CornerHandle, EdgeHandle, HandleDirection } from 'iris-editor-core';
import type { Kit } from '../kit.js';
import { CROP_TEXT } from '../plugins/crop/text.js';

export interface StageElements {
  readonly container: HTMLDivElement;
  readonly imageCanvas: HTMLCanvasElement;
  readonly overlayCanvas: HTMLCanvasElement;
  readonly handlesLayer: HTMLDivElement;
  readonly handles: Readonly<Record<HandleDirection, HTMLButtonElement>>;
  /**
   * Per-corner wrapper that `crop.css` shifts each corner button against. Without it
   * three of them end up off-screen.
   */
  readonly cornerAnchors: Readonly<Record<CornerHandle, HTMLDivElement>>;
  /** Dragging it moves the picture. Under the handles, over the canvases. */
  readonly bodyHitArea: HTMLDivElement;
}

const CORNERS: readonly CornerHandle[] = ['tl', 'tr', 'bl', 'br'];
const EDGES: readonly EdgeHandle[] = ['t', 'r', 'b', 'l'];

/** Build the interactive crop UI inside the stage. */
export function buildStageElements(kit: Kit): StageElements {
  const text = kit.text(CROP_TEXT);
  const container = document.createElement('div');
  container.className = 'iris-stage-container';

  const imageCanvas = document.createElement('canvas');
  imageCanvas.className = 'iris-stage-image';
  imageCanvas.setAttribute('aria-hidden', 'true');

  const overlayCanvas = document.createElement('canvas');
  overlayCanvas.className = 'iris-stage-overlay';
  overlayCanvas.setAttribute('aria-hidden', 'true');

  const bodyHitArea = document.createElement('div');
  bodyHitArea.className = 'iris-stage-body';

  const handlesLayer = document.createElement('div');
  handlesLayer.className = 'iris-handles';
  handlesLayer.setAttribute('role', 'group');
  handlesLayer.setAttribute('aria-label', text.region);

  const handles = {} as Record<HandleDirection, HTMLButtonElement>;
  for (const direction of EDGES) {
    const button = createHandle('edge', direction, text[HANDLE_WORDS[direction]]);
    handles[direction] = button;
    handlesLayer.appendChild(button);
  }

  const cornerAnchors = {} as Record<CornerHandle, HTMLDivElement>;
  for (const direction of CORNERS) {
    const anchor = document.createElement('div');
    anchor.className = 'iris-corner-anchor';
    anchor.dataset.direction = direction;
    const button = createHandle('circle', direction, text[HANDLE_WORDS[direction]]);
    anchor.appendChild(button);
    handles[direction] = button;
    cornerAnchors[direction] = anchor;
    handlesLayer.appendChild(anchor);
  }

  container.appendChild(imageCanvas);
  container.appendChild(overlayCanvas);
  container.appendChild(bodyHitArea);
  container.appendChild(handlesLayer);

  return {
    container,
    imageCanvas,
    overlayCanvas,
    handlesLayer,
    handles,
    cornerAnchors,
    bodyHitArea,
  };
}

function createHandle(
  shape: 'circle' | 'edge',
  direction: HandleDirection,
  label: string,
): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'iris-handle';
  button.dataset.shape = shape;
  button.dataset.direction = direction;
  button.setAttribute('aria-label', label);
  button.tabIndex = 0;
  return button;
}

const HANDLE_WORDS = {
  tl: 'topLeft',
  tr: 'topRight',
  bl: 'bottomLeft',
  br: 'bottomRight',
  t: 'top',
  r: 'right',
  b: 'bottom',
  l: 'left',
} as const satisfies Record<HandleDirection, string>;
