import { bakeFill, type FillState, initialFillState, type UtilityPlugin } from 'iris-editor-core';
import { mountFillUtility } from './mount.js';

export interface FillPluginOptions {
  /** Where the plugin's panel UI mounts. */
  readonly panelHost: HTMLElement;
}

export function createFillPlugin(options: FillPluginOptions): UtilityPlugin<FillState> {
  return {
    id: 'fill',
    init: () => initialFillState(),
    mount(stageHost, ctx, store) {
      return mountFillUtility({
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
