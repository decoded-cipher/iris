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
  type FramePresetId,
  type FrameState,
  type LoadedImage,
  loadImage,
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
} from 'iris-editor-ui';
import { DEFAULT_CROP_PRESETS } from './default-presets.js';
import { readFonts } from './fonts.js';
import { type SourceOptions, sourceToFile } from './source-image.js';
import type { ToolPlugins } from './tools.js';
import type { EditorOptions, PictureSource } from './types.js';

interface PanelHost {
  readonly panelHost: HTMLElement;
}

/** What the editor is built from. Tests swap parts that need a real browser. */
export interface EditorDependencies {
  sourceToFile(src: PictureSource, options?: SourceOptions): Promise<File>;
  loadImage(src: PictureSource): Promise<LoadedImage>;
  encodeSourceImage(source: SourceImage, options: EncodeOptions): Promise<File>;
  createCropPlugin(
    options: PanelHost & {
      presets: readonly CropPreset[];
      presetFilter: CropPresetFilter | undefined;
      toolbarHost: HTMLElement;
    },
  ): UtilityPlugin<CropState>;
  createRotatePlugin(): EditPlugin<RotateState>;
  createFlipPlugin(): EditPlugin<FlipState>;
  createFinetunePlugin(options: PanelHost): UtilityPlugin<FinetuneState>;
  createFilterPlugin(options: PanelHost): UtilityPlugin<FinetuneState>;
  createAnnotatePlugin(
    options: PanelHost & { fonts?: readonly FontChoice[] | undefined },
  ): UtilityPlugin<AnnotateState>;
  createStickerPlugin(
    options: PanelHost & { storageScope: string; storage?: KeyValueStorage | null | undefined },
  ): UtilityPlugin<AnnotateState>;
  createRedactPlugin(options: PanelHost): UtilityPlugin<RedactState>;
  createFillPlugin(options: PanelHost): UtilityPlugin<FillState>;
  createResizePlugin(options: PanelHost): UtilityPlugin<ResizeState>;
  createFramePlugin(
    options: PanelHost & { labels?: Partial<Record<FramePresetId, string>> | undefined },
  ): UtilityPlugin<FrameState>;
}

export const defaultDependencies: EditorDependencies = {
  sourceToFile,
  loadImage,
  encodeSourceImage,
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
  options: EditorOptions & { readonly storageScope: string },
  hosts: { readonly panel: HTMLElement; readonly toolbar: HTMLElement },
  own: {
    readonly tools: readonly CustomTool[];
    readonly onError: CustomPluginOptions['onError'];
  },
): ToolPlugins {
  const panelHost = hosts.panel;
  return {
    crop: dependencies.createCropPlugin({
      presets: options.cropPresets ?? DEFAULT_CROP_PRESETS,
      presetFilter: options.cropPresetFilter,
      panelHost,
      toolbarHost: hosts.toolbar,
    }),
    rotate: dependencies.createRotatePlugin(),
    flip: dependencies.createFlipPlugin(),
    filter: dependencies.createFilterPlugin({ panelHost }),
    finetune: dependencies.createFinetunePlugin({ panelHost }),
    redact: dependencies.createRedactPlugin({ panelHost }),
    fill: dependencies.createFillPlugin({ panelHost }),
    frame: dependencies.createFramePlugin({ panelHost, labels: options.frameLabels }),
    annotate: dependencies.createAnnotatePlugin({ panelHost, fonts: readFonts(options.fonts) }),
    sticker: dependencies.createStickerPlugin({
      panelHost,
      storageScope: options.storageScope,
      storage: options.storage,
    }),
    custom: own.tools.map((tool) => createCustomPlugin(tool, { panelHost, onError: own.onError })),
    resize: dependencies.createResizePlugin({ panelHost }),
  };
}
