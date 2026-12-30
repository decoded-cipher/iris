import {
  type AnnotateState,
  type CropPreset,
  type CropPresetFilter,
  type CropState,
  type EditPlugin,
  type EncodeOptions,
  encodeSourceImage,
  type FillState,
  type FinetuneState,
  type FlipState,
  type FontChoice,
  type FrameState,
  type LoadedImage,
  loadImage,
  prepareSaving,
  type RedactState,
  type ResizeState,
  type RotateState,
  type SourceImage,
  type UtilityPlugin,
} from 'iris-editor-core';
import {
  type CustomPluginOptions,
  type CustomTool,
  createAnnotatePlugin,
  createCropPlugin,
  createCustomPlugin,
  createFillPlugin,
  createFilterPlugin,
  createFinetunePlugin,
  createFlipPlugin,
  createFramePlugin,
  createRedactPlugin,
  createResizePlugin,
  createRotatePlugin,
  createStickerPlugin,
  type KeyValueStorage,
  type Kit,
} from 'iris-editor-ui';
import { DEFAULT_CROP_PRESETS } from './default-presets.js';
import { readFonts } from './fonts.js';
import { type SourceOptions, sourceToFile } from './source-image.js';
import type { ToolPlugins } from './tools.js';
import type { EditorOptions, PictureSource } from './types.js';

interface PanelOptions {
  readonly kit: Kit;
  readonly panelHost: HTMLElement;
}

/** What the editor is built from. Tests swap parts that need a real browser. */
export interface EditorDependencies {
  sourceToFile(src: PictureSource, options?: SourceOptions): Promise<File>;
  loadImage(src: PictureSource): Promise<LoadedImage>;
  encodeSourceImage(source: SourceImage, options: EncodeOptions): Promise<File>;
  /** Get the code for saving, which is loaded separately. */
  prepareSaving(): void;
  createCropPlugin(
    options: PanelOptions & {
      presets: readonly CropPreset[];
      presetFilter: CropPresetFilter | undefined;
      toolbarHost: HTMLElement;
    },
  ): UtilityPlugin<CropState>;
  createRotatePlugin(): EditPlugin<RotateState>;
  createFlipPlugin(): EditPlugin<FlipState>;
  createFinetunePlugin(options: PanelOptions): UtilityPlugin<FinetuneState>;
  createFilterPlugin(options: PanelOptions): UtilityPlugin<FinetuneState>;
  createAnnotatePlugin(
    options: PanelOptions & { fonts?: readonly FontChoice[] | undefined },
  ): UtilityPlugin<AnnotateState>;
  createStickerPlugin(
    options: PanelOptions & { storageScope: string; storage?: KeyValueStorage | null | undefined },
  ): UtilityPlugin<AnnotateState>;
  createRedactPlugin(options: PanelOptions): UtilityPlugin<RedactState>;
  createFillPlugin(options: PanelOptions): UtilityPlugin<FillState>;
  createResizePlugin(options: PanelOptions): UtilityPlugin<ResizeState>;
  createFramePlugin(options: PanelOptions): UtilityPlugin<FrameState>;
}

export const defaultDependencies: EditorDependencies = {
  sourceToFile,
  loadImage,
  encodeSourceImage,
  prepareSaving,
  createCropPlugin,
  createRotatePlugin,
  createFlipPlugin,
  createFinetunePlugin,
  createFilterPlugin,
  createAnnotatePlugin,
  createStickerPlugin,
  createRedactPlugin,
  createResizePlugin,
  createFillPlugin,
  createFramePlugin,
};

export function createPlugins(
  dependencies: EditorDependencies,
  options: EditorOptions & { readonly kit: Kit; readonly storageScope: string },
  hosts: { readonly panel: HTMLElement; readonly toolbar: HTMLElement },
  own: {
    readonly tools: readonly CustomTool[];
    readonly onError: CustomPluginOptions['onError'];
  },
): ToolPlugins {
  const panel = { kit: options.kit, panelHost: hosts.panel };
  return {
    crop: dependencies.createCropPlugin({
      ...panel,
      presets: options.cropPresets ?? DEFAULT_CROP_PRESETS,
      presetFilter: options.cropPresetFilter,
      toolbarHost: hosts.toolbar,
    }),
    rotate: dependencies.createRotatePlugin(),
    flip: dependencies.createFlipPlugin(),
    filter: dependencies.createFilterPlugin(panel),
    finetune: dependencies.createFinetunePlugin(panel),
    redact: dependencies.createRedactPlugin(panel),
    fill: dependencies.createFillPlugin(panel),
    frame: dependencies.createFramePlugin(panel),
    annotate: dependencies.createAnnotatePlugin({ ...panel, fonts: readFonts(options.fonts) }),
    sticker: dependencies.createStickerPlugin({
      ...panel,
      storageScope: options.storageScope,
      storage: options.storage,
    }),
    custom: own.tools.map((tool) =>
      createCustomPlugin(tool, { panelHost: hosts.panel, onError: own.onError }),
    ),
    resize: dependencies.createResizePlugin(panel),
  };
}
