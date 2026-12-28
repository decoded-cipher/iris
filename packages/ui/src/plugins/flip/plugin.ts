import { bakeFlip, type EditPlugin, type FlipState, initialFlipState } from 'iris-editor-core';

/** State and bake only: flips are edited on the Crop screen. */
export function createFlipPlugin(): EditPlugin<FlipState> {
  return {
    id: 'flip',
    init: () => initialFlipState(),
    bake: bakeFlip,
  };
}
