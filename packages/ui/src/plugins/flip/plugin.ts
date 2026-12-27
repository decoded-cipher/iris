import {
  bakeFlip,
  type FlipState,
  initialFlipState,
  type UtilityPlugin,
} from '@magicpages/kalotyp-core';

/** State and bake only: flips are edited on the Crop screen. */
export function createFlipPlugin(): UtilityPlugin<FlipState> {
  return {
    id: 'flip',
    init: () => initialFlipState(),
    mount: () => ({ destroy() {} }),
    bake: bakeFlip,
  };
}
