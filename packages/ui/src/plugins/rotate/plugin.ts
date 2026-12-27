import {
  bakeRotate,
  initialRotateState,
  type RotateState,
  type UtilityPlugin,
} from '@magicpages/kalotyp-core';

/** State and bake only: turns and the straighten angle are edited on the Crop screen. */
export function createRotatePlugin(): UtilityPlugin<RotateState> {
  return {
    id: 'rotate',
    init: () => initialRotateState(),
    mount: () => ({ destroy() {} }),
    bake: bakeRotate,
  };
}
