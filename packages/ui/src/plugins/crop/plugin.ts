import {
  bakeCrop,
  type CropPreset,
  type CropPresetFilter,
  type CropState,
  initialCropState,
  type UtilityPlugin,
} from 'iris-editor-core';
import type { Kit } from '../../kit.js';

const UTILITY_ID = 'crop';

export interface CropPluginOptions {
  readonly kit: Kit;
  /** The shapes to offer. */
  readonly presets: readonly CropPreset[];
  /** Offer only wide or only tall shapes. */
  readonly presetFilter: CropPresetFilter | undefined;
  /** Panel host (closed-over); stage host is the `mount()` argument. */
  readonly panelHost: HTMLElement;
  /** Row above the image, for Rotate left, the flips and Crop shape. */
  readonly toolbarHost?: HTMLElement;
}

export function createCropPlugin(options: CropPluginOptions): UtilityPlugin<CropState> {
  return {
    id: 'crop',
    init(ctx) {
      return initialCropState({
        imageSize: { width: ctx.source.width, height: ctx.source.height },
        presets: options.presets,
        filter: options.presetFilter,
      });
    },
    async load() {
      const { mountCropUtility } = await import('./mount.js');
      return (stageHost, ctx, store) =>
        mountCropUtility({
          kit: options.kit,
          stageHost,
          utilHost: options.panelHost,
          source: ctx.source,
          ...(options.toolbarHost ? { toolbarHost: options.toolbarHost } : {}),
          ...(ctx.geometry ? { geometry: ctx.geometry } : {}),
          later: ctx.later,
          presets: options.presets,
          presetFilter: options.presetFilter,
          store,
          viewport: ctx.viewport,
          onCommit: () => ctx.bus.emit('commit', { utility: UTILITY_ID }),
        });
    },
    async bake(state, source) {
      return bakeCrop(source, { rect: state.rect, round: state.round });
    },
  };
}
