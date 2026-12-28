import {
  type AnnotateState,
  bakeAnnotate,
  type FontChoice,
  initialAnnotateState,
  type UtilityPlugin,
} from 'iris-editor-core';
import type { Kit } from '../../kit.js';
import { prepareTextFonts } from './fonts-loader.js';

export interface AnnotatePluginOptions {
  readonly kit: Kit;
  /**
   * Where the plugin's panel UI mounts. The plugin's stage UI is
   * mounted into the `host` argument of the standard plugin `mount()`
   * call. Same panel-host-as-closure pattern the other plugins use
   * (see `crop/plugin.ts`).
   */
  readonly panelHost: HTMLElement;
  /** The page's own fonts, offered instead of the built-in ones. */
  readonly fonts?: readonly FontChoice[] | undefined;
}

/**
 * Build the annotation `UtilityPlugin` instance for one editor
 * session. Each `openDefaultEditor` call gets a fresh plugin closing
 * over its own panel host.
 *
 * The chain position (annotate before resize) is the editor's
 * concern; this factory just supplies the bake.
 */
export function createAnnotatePlugin(options: AnnotatePluginOptions): UtilityPlugin<AnnotateState> {
  return {
    id: 'annotate',
    init: (ctx) =>
      initialAnnotateState({
        imageSize: { width: ctx.source.width, height: ctx.source.height },
        fontFamily: options.fonts?.[0]?.family,
      }),
    async load() {
      const { mountAnnotateUtility } = await import('./mount.js');
      return (stageHost, ctx, store) =>
        mountAnnotateUtility({
          kit: options.kit,
          stageHost,
          utilHost: options.panelHost,
          fonts: options.fonts,
          source: ctx.source,
          store,
          viewport: ctx.viewport,
          later: ctx.later,
          onCommit: (merge) => ctx.bus.emit('commit', { utility: 'annotate', merge }),
          onAnnounce: (message) => ctx.bus.emit('announce', { message }),
        });
    },
    async bake({ shapes }, source) {
      await prepareTextFonts(shapes, options.fonts !== undefined);
      return bakeAnnotate({ shapes }, source);
    },
  };
}
