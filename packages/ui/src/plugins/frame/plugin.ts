import {
  bakeFrame,
  type FrameState,
  initialFrameState,
  type UtilityPlugin,
} from 'iris-editor-core';
import type { Kit } from '../../kit.js';

export interface FramePluginOptions {
  readonly kit: Kit;
  /** Where the plugin's panel UI mounts. */
  readonly panelHost: HTMLElement;
}

export function createFramePlugin(options: FramePluginOptions): UtilityPlugin<FrameState> {
  return {
    id: 'frame',
    init: () => initialFrameState(),
    async load() {
      const { mountFrameUtility } = await import('./mount.js');
      return (stageHost, ctx, store) =>
        mountFrameUtility({
          kit: options.kit,
          stageHost,
          utilHost: options.panelHost,
          source: ctx.source,
          store,
          viewport: ctx.viewport,
          later: ctx.later,
          onCommit: () => ctx.bus.emit('commit', { utility: 'frame' }),
        });
    },
    bake: (state, source) => bakeFrame(state, source),
  };
}
