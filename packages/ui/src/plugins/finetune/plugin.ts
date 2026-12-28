import {
  bakeFinetune,
  type FinetuneState,
  initialFinetuneState,
  type UtilityPlugin,
} from 'iris-editor-core';

export interface FinetunePluginOptions {
  readonly panelHost: HTMLElement;
}

export function createFinetunePlugin(options: FinetunePluginOptions): UtilityPlugin<FinetuneState> {
  return {
    id: 'finetune',
    init: () => initialFinetuneState(),
    async load() {
      const { mountFinetuneUtility } = await import('./mount.js');
      return (stageHost, ctx, store) =>
        mountFinetuneUtility({
          stageHost,
          utilHost: options.panelHost,
          source: ctx.source,
          store,
          viewport: ctx.viewport,
          later: ctx.later,
          tones: ctx.tones,
          onCommit: () => ctx.bus.emit('commit', { utility: 'finetune' }),
        });
    },
    bake: bakeFinetune,
  };
}
