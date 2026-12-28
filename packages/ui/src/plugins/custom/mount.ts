/** The screen of a page's own tool: the picture, and a panel for the page to fill. */

import {
  type LaterEdits,
  plainCopy,
  type SourceImage,
  type Store,
  type UtilityHandle,
  type ViewportController,
} from 'iris-editor-core';
import { showLivePicture } from '../../canvas/live-picture.js';
import { trackFill } from '../../dom/field.js';
import type { ToolControls } from './custom-tool.js';
import type { CustomPlugin } from './plugin.js';

export interface MountCustomOptions {
  readonly stageHost: HTMLElement;
  readonly panelHost: HTMLElement;
  readonly source: SourceImage;
  readonly store: Store<object>;
  readonly viewport: ViewportController | undefined;
  readonly later: LaterEdits | undefined;
  readonly plugin: Pick<CustomPlugin, 'paint' | 'prepare'>;
  /** The page's code. It can give back what to call at the end. */
  open(controls: ToolControls): unknown;
  onError(error: unknown): void;
  onCommit(): void;
  onAnnounce(message: string): void;
}

export function mountCustomUtility(options: MountCustomOptions): UtilityHandle {
  const { source, store, plugin } = options;
  const size = { width: source.width, height: source.height };
  /** The last state that is ready to be painted. */
  let shown = store.get();
  const picture = showLivePicture({
    ...options,
    paint: (ctx) => plugin.paint(ctx, shown, size),
  });

  const panel = document.createElement('div');
  panel.className = 'iris-custom-panel';
  options.panelHost.appendChild(panel);

  let isOpen = true;
  const unsubscribe = store.subscribe(async (state) => {
    try {
      await plugin.prepare(state);
    } catch (error) {
      options.onError(error);
    }
    if (!isOpen || store.get() !== state) return;
    shown = state;
    picture.refresh();
  });

  let close: unknown;
  try {
    close = options.open({
      panel,
      picture: size,
      get state() {
        return store.get();
      },
      set(changes) {
        if (!isOpen) return;
        const next = plainCopy({ ...store.get(), ...changes });
        store.update(() => next);
      },
      commit() {
        if (isOpen) options.onCommit();
      },
      announce: options.onAnnounce,
    });
  } catch (error) {
    options.onError(error);
  }
  for (const range of panel.querySelectorAll<HTMLInputElement>('input[type="range"]')) {
    trackFill(range);
  }

  return {
    destroy() {
      // Before the page's code, so that closing can't change what an undo just put back.
      isOpen = false;
      try {
        if (typeof close === 'function') close();
      } catch (error) {
        options.onError(error);
      }
      unsubscribe();
      picture.destroy();
      panel.remove();
    },
  };
}
