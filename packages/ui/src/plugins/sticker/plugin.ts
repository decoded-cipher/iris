import {
  type AnnotateState,
  bakeAnnotate,
  initialAnnotateState,
  type UtilityPlugin,
} from 'iris-editor-core';
import type { KeyValueStorage } from '../../preferences/key-value.js';
import { createStickerLibrary } from './library.js';
import { mountStickerUtility } from './mount.js';

export interface StickerPluginOptions {
  /** Where the panel mounts (same panel-host-as-closure pattern as the other plugins). */
  readonly panelHost: HTMLElement;
  /** Where "Your stickers" are kept; pass the same value as for the preferences. */
  readonly storageScope: string;
  readonly storage?: KeyValueStorage | null | undefined;
}

/**
 * Sticker tab. Stickers are annotate shapes, so the editor registers this
 * plugin against the annotate slot's store; `init` and `bake` are the
 * annotate ones, which lets a sticker commit bake through this slot directly.
 */
export function createStickerPlugin(options: StickerPluginOptions): UtilityPlugin<AnnotateState> {
  const library = createStickerLibrary(options.storageScope, options.storage);
  return {
    id: 'sticker',
    init: (ctx) =>
      initialAnnotateState({ imageSize: { width: ctx.source.width, height: ctx.source.height } }),
    mount(stageHost, ctx, store) {
      const handle = mountStickerUtility({
        stageHost,
        utilHost: options.panelHost,
        source: ctx.source,
        store,
        library,
        viewport: ctx.viewport,
        onCommit: (merge) => ctx.bus.emit('commit', { utility: 'sticker', merge }),
        onAnnounce: (message) => ctx.bus.emit('announce', { message }),
      });
      return { destroy: () => handle.destroy() };
    },
    bake: (state, source) => bakeAnnotate({ shapes: state.shapes }, source),
  };
}
