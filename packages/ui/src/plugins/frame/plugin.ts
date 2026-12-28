import {
  bakeFrame,
  type FramePresetId,
  type FrameState,
  initialFrameState,
  type UtilityPlugin,
} from 'inovus-iris-core';
import { mountFrameUtility } from './mount.js';

export interface FramePluginOptions {
  /** Where the plugin's panel UI mounts. */
  readonly panelHost: HTMLElement;
  /** Names to show instead of the presets' own, by id. */
  readonly labels?: Partial<Record<FramePresetId, string>> | undefined;
}

export function createFramePlugin(options: FramePluginOptions): UtilityPlugin<FrameState> {
  return {
    id: 'frame',
    init: () => initialFrameState(),
    mount(stageHost, ctx, store) {
      const handle = mountFrameUtility({
        stageHost,
        utilHost: options.panelHost,
        source: ctx.source,
        store,
        viewport: ctx.viewport,
        later: ctx.later,
        labels: options.labels,
        onCommit: () => ctx.bus.emit('commit', { utility: 'frame' }),
      });
      return { destroy: () => handle.destroy() };
    },
    bake: (state, source) => bakeFrame(state, source),
  };
}
