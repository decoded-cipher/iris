import {
  bakeRedact,
  initialRedactState,
  type RedactState,
  type UtilityPlugin,
} from 'iris-editor-core';
import type { Kit } from '../../kit.js';

export interface RedactPluginOptions {
  readonly kit: Kit;
  /** Where the plugin's panel UI mounts. */
  readonly panelHost: HTMLElement;
}

/** Build the redact tool for one editor session. */
export function createRedactPlugin(options: RedactPluginOptions): UtilityPlugin<RedactState> {
  return {
    id: 'redact',
    init: (ctx) =>
      initialRedactState({ imageSize: { width: ctx.source.width, height: ctx.source.height } }),
    async load() {
      const { mountRedactUtility } = await import('./mount.js');
      return (stageHost, ctx, store) =>
        mountRedactUtility({
          kit: options.kit,
          stageHost,
          utilHost: options.panelHost,
          source: ctx.source,
          store,
          viewport: ctx.viewport,
          later: ctx.later,
          onCommit: (merge) => ctx.bus.emit('commit', { utility: 'redact', merge }),
          onAnnounce: (message) => ctx.bus.emit('announce', { message }),
        });
    },
    bake: (state, source) => bakeRedact({ regions: state.regions }, source),
  };
}
