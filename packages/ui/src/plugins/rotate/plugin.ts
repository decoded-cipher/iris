import {
  bakeRotate,
  type EditPlugin,
  initialRotateState,
  type RotateState,
} from 'iris-editor-core';

/** State and bake only: turns and the straighten angle are edited on the Crop screen. */
export function createRotatePlugin(): EditPlugin<RotateState> {
  return {
    id: 'rotate',
    init: () => initialRotateState(),
    bake: bakeRotate,
  };
}
