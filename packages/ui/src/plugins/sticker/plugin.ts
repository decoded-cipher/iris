import {
  type AnnotateState,
  bakeAnnotate,
  initialAnnotateState,
  type UtilityPlugin,
} from 'iris-editor-core';
import type { Kit } from '../../kit.js';
import type { KeyValueStorage } from '../../preferences/key-value.js';
import type { StickerLibrary } from './library.js';

export interface StickerPluginOptions {
  readonly kit: Kit;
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
  // One for each editor, so it opens again where the user left it.
  let library: StickerLibrary | undefined;
  return {
    id: 'sticker',
    init: (ctx) =>
      initialAnnotateState({ imageSize: { width: ctx.source.width, height: ctx.source.height } }),
    async load() {
      const { createStickerLibrary, mountStickerUtility } = await import('./mount.js');
      library ??= createStickerLibrary(options.kit, options.storageScope, options.storage);
      const stickers = library;
      return (stageHost, ctx, store) =>
        mountStickerUtility({
          kit: options.kit,
          stageHost,
          utilHost: options.panelHost,
          source: ctx.source,
          store,
          library: stickers,
          viewport: ctx.viewport,
          later: ctx.later,
          onCommit: (merge) => ctx.bus.emit('commit', { utility: 'sticker', merge }),
          onAnnounce: (message) => ctx.bus.emit('announce', { message }),
        });
    },
    bake: (state, source) => bakeAnnotate({ shapes: state.shapes }, source),
  };
}
