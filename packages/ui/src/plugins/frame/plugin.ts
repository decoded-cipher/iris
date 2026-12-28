import {
  bakeFrame,
  type FramePresetId,
  type FrameState,
  initialFrameState,
  type UtilityPlugin,
} from 'iris-editor-core';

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
    async load() {
      const { mountFrameUtility } = await import('./mount.js');
      return (stageHost, ctx, store) =>
        mountFrameUtility({
          stageHost,
          utilHost: options.panelHost,
          source: ctx.source,
          store,
          viewport: ctx.viewport,
          later: ctx.later,
          labels: options.labels,
          onCommit: () => ctx.bus.emit('commit', { utility: 'frame' }),
        });
    },
    bake: (state, source) => bakeFrame(state, source),
  };
}
