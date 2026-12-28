/** The layers of the Redact screen: the picture, the pointer surface and the handles. */

import { SELECTION_TEXT } from '../../dom/text.js';
import type { Kit } from '../../kit.js';

export interface RedactStageElements {
  readonly container: HTMLDivElement;
  readonly imageCanvas: HTMLCanvasElement;
  readonly hitArea: HTMLDivElement;
  readonly handlesLayer: HTMLDivElement;
}

export function buildRedactStage(kit: Kit): RedactStageElements {
  const container = document.createElement('div');
  container.className = 'iris-redact-stage';

  const imageCanvas = document.createElement('canvas');
  imageCanvas.className = 'iris-redact-image';
  imageCanvas.setAttribute('aria-hidden', 'true');

  const hitArea = document.createElement('div');
  hitArea.className = 'iris-redact-hit';
  hitArea.setAttribute('role', 'presentation');

  const handlesLayer = document.createElement('div');
  handlesLayer.className = 'iris-redact-handles';
  handlesLayer.setAttribute('role', 'group');
  handlesLayer.setAttribute('aria-label', kit.text(SELECTION_TEXT).areaHandles);

  container.appendChild(hitArea);
  container.appendChild(handlesLayer);

  return { container, imageCanvas, hitArea, handlesLayer };
}
