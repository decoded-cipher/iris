/** "Crop boundary": whether the crop stops at the edge of the picture. */

import { type CropState, type Store, setCropRoom } from 'iris-editor-core';
import { type NestedModalHandle, openNestedModal } from '../../dom/nested-modal.js';
import type { Kit } from '../../kit.js';
import { CROP_TEXT } from './text.js';

export function openBoundaryPopover(options: {
  kit: Kit;
  host: HTMLElement;
  anchor: HTMLElement;
  store: Store<CropState>;
  onCrop(crop: CropState): void;
  onClose(): void;
}): NestedModalHandle {
  const { kit, store, anchor } = options;
  const text = kit.text(CROP_TEXT);
  const body = document.createElement('div');
  body.className = 'iris-preset-row';
  body.setAttribute('role', 'radiogroup');
  body.setAttribute('aria-label', text.boundary);
  for (const room of [false, true]) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'iris-preset-button';
    button.setAttribute('role', 'radio');
    button.setAttribute('aria-checked', String(store.get().room === room));
    button.textContent = room ? text.noBoundary : text.pictureEdge;
    button.addEventListener('click', () => {
      if (store.get().room !== room) options.onCrop(setCropRoom(store.get(), room));
      handle.close();
    });
    body.append(button);
  }

  anchor.setAttribute('aria-expanded', 'true');
  const handle = openNestedModal({
    kit,
    host: options.host,
    anchor,
    title: text.boundary,
    showCloseButton: false,
    body,
    variant: 'iris-shape-popover',
    onClose: () => {
      anchor.setAttribute('aria-expanded', 'false');
      options.onClose();
    },
  });
  return handle;
}
