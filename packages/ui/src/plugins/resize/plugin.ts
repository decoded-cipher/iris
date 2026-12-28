import {
  bakeResize,
  initialResizeState,
  type ResizeState,
  type UtilityPlugin,
} from 'iris-editor-core';

export interface ResizePluginOptions {
  readonly panelHost: HTMLElement;
}

export function createResizePlugin(options: ResizePluginOptions): UtilityPlugin<ResizeState> {
  return {
    id: 'resize',
    init: () => initialResizeState(),
    async load() {
      const { mountResizeUtility } = await import('./mount.js');
      return (stageHost, ctx, store) =>
        mountResizeUtility({
          stageHost,
          utilHost: options.panelHost,
          source: ctx.source,
          store,
          viewport: ctx.viewport,
          onCommit: () => ctx.bus.emit('commit', { utility: 'resize' }),
        });
    },
    bake: bakeResize,
  };
}
