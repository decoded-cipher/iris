import { bakeFill, type FillState, initialFillState, type UtilityPlugin } from 'iris-editor-core';
import type { Kit } from '../../kit.js';

export interface FillPluginOptions {
  readonly kit: Kit;
  /** Where the plugin's panel UI mounts. */
  readonly panelHost: HTMLElement;
}

export function createFillPlugin(options: FillPluginOptions): UtilityPlugin<FillState> {
  return {
    id: 'fill',
    init: () => initialFillState(),
    async load() {
      const { mountFillUtility } = await import('./mount.js');
      return (stageHost, ctx, store) =>
        mountFillUtility({
          kit: options.kit,
          stageHost,
          utilHost: options.panelHost,
          source: ctx.source,
          store,
          viewport: ctx.viewport,
          later: ctx.later,
          onCommit: () => ctx.bus.emit('commit', { utility: 'fill' }),
        });
    },
    bake: (state, source) => bakeFill(state, source),
  };
}
