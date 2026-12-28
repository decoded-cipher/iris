import {
  bakeFinetune,
  DEFAULT_FINETUNE_STATE,
  type FinetuneState,
  type UtilityPlugin,
} from 'iris-editor-core';
import type { Kit } from '../../kit.js';

export interface FilterPluginOptions {
  readonly kit: Kit;
  readonly panelHost: HTMLElement;
}

/** A filter is a ready-made set of finetune adjustments, kept apart from the user's own. */
export function createFilterPlugin(options: FilterPluginOptions): UtilityPlugin<FinetuneState> {
  return {
    id: 'filter',
    init: () => DEFAULT_FINETUNE_STATE,
    async load() {
      const { mountFilterUtility } = await import('./mount.js');
      return (stageHost, ctx, store) =>
        mountFilterUtility({
          kit: options.kit,
          stageHost,
          utilHost: options.panelHost,
          source: ctx.source,
          store,
          viewport: ctx.viewport,
          later: ctx.later,
          tones: ctx.tones,
          onCommit: () => ctx.bus.emit('commit', { utility: 'filter' }),
        });
    },
    bake: bakeFinetune,
  };
}
