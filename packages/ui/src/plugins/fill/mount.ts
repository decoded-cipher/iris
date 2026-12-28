/** The Fill screen: a colour behind the see-through parts of the picture. */

import {
  type FillState,
  hasSeeThroughParts,
  type LaterEdits,
  paintFill,
  type SourceImage,
  type Store,
  type ViewportController,
} from 'iris-editor-core';
import { showLivePicture } from '../../canvas/live-picture.js';
import type { Kit } from '../../kit.js';
import { buildFillPanel } from './panel.js';

export interface MountFillOptions {
  readonly kit: Kit;
  readonly stageHost: HTMLElement;
  readonly utilHost: HTMLElement;
  readonly source: SourceImage;
  readonly store: Store<FillState>;
  readonly viewport?: ViewportController | undefined;
  readonly later?: LaterEdits | undefined;
  readonly onCommit?: (() => void) | undefined;
}

export function mountFillUtility(options: MountFillOptions): { destroy(): void } {
  const { stageHost, utilHost, source, store, viewport, later, onCommit } = options;
  const picture = showLivePicture({
    stageHost,
    source,
    viewport,
    later,
    paint: (ctx) => paintFill(ctx, store.get(), source.width, source.height),
  });

  const panel = buildFillPanel({
    kit: options.kit,
    color: store.get().color,
    isUseful: hasSeeThroughParts(source),
    onChange(color) {
      store.set({ color });
      onCommit?.();
    },
  });
  utilHost.appendChild(panel.container);
  panel.revealActive();

  const unsubscribe = store.subscribe(({ color }) => {
    panel.setColor(color);
    picture.refresh();
  });

  return {
    destroy() {
      unsubscribe();
      picture.destroy();
      panel.container.remove();
    },
  };
}
