/** Parts for the unit tests, which have no real canvas. */

import type {
  AnnotateState,
  CropPreset,
  CropState,
  FillState,
  FinetuneState,
  FlipState,
  FrameState,
  LoadedImage,
  RedactState,
  ResizeState,
  RotateState,
  SourceImage,
  UtilityPlugin,
} from 'iris-editor-core';
import { defaultStylePalette, initialFinetuneState } from 'iris-editor-core';
import type { EditorDependencies } from './dependencies.js';

export const sourceFile = new File([new Uint8Array([137, 80, 78, 71])], 'unedited.png', {
  type: 'image/png',
});

/**
 * jsdom can't decode images or run a 2D canvas. The two unit tests that
 * round-trip through bake/encode use this stubbed dependency set so we
 * exercise the wiring without depending on those runtimes. The full
 * crop-bake-encode pipeline is verified by the Playwright E2E suite.
 */
export function makeStubDeps(overrides: Partial<EditorDependencies> = {}): EditorDependencies {
  const stubLoaded: LoadedImage = {
    element: document.createElement('img'),
    width: 800,
    height: 600,
  };
  const stubCrop: UtilityPlugin<CropState> = {
    id: 'crop',
    init: () => ({
      rect: { x: 0, y: 0, width: 800, height: 600 },
      aspectRatio: undefined,
      activePresetIndex: -1,
      room: false,
      round: false,
      presets: [] as readonly CropPreset[],
      imageSize: { width: 800, height: 600 },
    }),
    mount: () => ({ destroy: () => {} }),
    bake: async (_state, source: SourceImage) => source,
  };
  const stubRotate: UtilityPlugin<RotateState> = {
    id: 'rotate',
    init: () => ({ quarterTurns: 0, freeAngle: 0 }),
    mount: () => ({ destroy: () => {} }),
    bake: async (_state, source: SourceImage) => source,
  };
  const stubFlip: UtilityPlugin<FlipState> = {
    id: 'flip',
    init: () => ({ horizontal: false, vertical: false }),
    mount: () => ({ destroy: () => {} }),
    bake: async (_state, source: SourceImage) => source,
  };
  const stubFinetune: UtilityPlugin<FinetuneState> = {
    id: 'finetune',
    init: initialFinetuneState,
    mount: () => ({ destroy: () => {} }),
    bake: async (_state, source: SourceImage) => source,
  };
  const stubFilter: UtilityPlugin<FinetuneState> = {
    id: 'filter',
    init: initialFinetuneState,
    mount: () => ({ destroy: () => {} }),
    bake: async (_state, source: SourceImage) => source,
  };
  const stubAnnotate: UtilityPlugin<AnnotateState> = {
    id: 'annotate',
    init: () => ({
      shapes: [],
      selectedId: null,
      activeTool: 'select',
      currentStyle: defaultStylePalette(1, 32),
      imageSize: { width: 800, height: 600 },
      nextShapeNumber: 1,
    }),
    mount: () => ({ destroy: () => {} }),
    bake: async (_state, source: SourceImage) => source,
  };
  const stubSticker: UtilityPlugin<AnnotateState> = {
    ...stubAnnotate,
    id: 'sticker',
  };
  const stubResize: UtilityPlugin<ResizeState> = {
    id: 'resize',
    init: () => ({ scaleX: 1, scaleY: 1, lockAspect: true }),
    mount: () => ({ destroy: () => {} }),
    bake: async (_state, source: SourceImage) => source,
  };
  const stubRedact: UtilityPlugin<RedactState> = {
    id: 'redact',
    init: () => ({
      regions: [],
      nextRegionNumber: 1,
      selectedId: null,
      currentMode: 'pixelate',
      currentColor: '#000000',
      imageSize: { width: 800, height: 600 },
    }),
    mount: () => ({ destroy: () => {} }),
    bake: async (_state, source: SourceImage) => source,
  };
  const stubFill: UtilityPlugin<FillState> = {
    id: 'fill',
    init: () => ({ color: null }),
    mount: () => ({ destroy: () => {} }),
    bake: async (_state, source: SourceImage) => source,
  };
  const stubFrame: UtilityPlugin<FrameState> = {
    id: 'frame',
    init: () => ({ presetId: 'none', color: '#000000' }),
    mount: () => ({ destroy: () => {} }),
    bake: async (_state, source: SourceImage) => source,
  };
  return {
    sourceToFile: async (src) =>
      src instanceof File
        ? src
        : src instanceof Blob
          ? new File([src], 'stub.png', { type: 'image/png' })
          : new File([new Uint8Array(0)], 'stub.png', { type: 'image/png' }),
    loadImage: async () => stubLoaded,
    encodeSourceImage: async (_source, options) =>
      new File([new Uint8Array([1, 2, 3])], options.sourceName ?? 'edited.png', {
        type: 'image/png',
      }),
    createCropPlugin: () => stubCrop,
    createRotatePlugin: () => stubRotate,
    createFlipPlugin: () => stubFlip,
    createFinetunePlugin: () => stubFinetune,
    createFilterPlugin: () => stubFilter,
    createAnnotatePlugin: () => stubAnnotate,
    createStickerPlugin: () => stubSticker,
    createRedactPlugin: () => stubRedact,
    createResizePlugin: () => stubResize,
    createFillPlugin: () => stubFill,
    createFramePlugin: () => stubFrame,
    ...overrides,
  };
}
