import {
  bakeFinetune,
  DEFAULT_FINETUNE_STATE,
  type FinetuneState,
  type UtilityPlugin,
} from 'inovus-iris-core';
import { mountFilterUtility } from './mount.js';

export interface FilterPluginOptions {
  readonly panelHost: HTMLElement;
}

/** A filter is a ready-made set of finetune adjustments, kept apart from the user's own. */
export function createFilterPlugin(options: FilterPluginOptions): UtilityPlugin<FinetuneState> {
  return {
    id: 'filter',
    init: () => DEFAULT_FINETUNE_STATE,
    mount(stageHost, ctx, store) {
      const handle = mountFilterUtility({
        stageHost,
        utilHost: options.panelHost,
        source: ctx.source,
        store,
        viewport: ctx.viewport,
        later: ctx.later,
        tones: ctx.tones,
        onCommit: () => ctx.bus.emit('commit', { utility: 'filter' }),
      });
      return { destroy: () => handle.destroy() };
    },
    bake: bakeFinetune,
  };
}
