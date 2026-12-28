import {
  bakeResize,
  initialResizeState,
  type ResizeState,
  type UtilityPlugin,
} from 'iris-editor-core';
import type { Kit } from '../../kit.js';

export interface ResizePluginOptions {
  readonly kit: Kit;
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
          kit: options.kit,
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
