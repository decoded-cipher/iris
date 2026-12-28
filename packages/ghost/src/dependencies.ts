import {
  type AnnotateState,
  type CropPreset,
  type CropPresetFilter,
  type CropState,
  type EncodeOptions,
  encodeSourceImage,
  type FillState,
  type FinetuneState,
  type FlipState,
  type FramePresetId,
  type FrameState,
  type LoadedImage,
  loadImage,
  type RedactState,
  type ResizeState,
  type RotateState,
  type SourceImage,
  type UtilityPlugin,
} from 'inovus-iris-core';
import {
  createAnnotatePlugin,
  createCropPlugin,
  createFillPlugin,
  createFilterPlugin,
  createFinetunePlugin,
  createFlipPlugin,
  createFramePlugin,
  createRedactPlugin,
  createResizePlugin,
  createRotatePlugin,
  createStickerPlugin,
  getSiteScope,
} from 'inovus-iris-ui';
import type { EditorOptions } from './contract.js';
import { DEFAULT_CROP_PRESETS } from './default-presets.js';
import { readFrameLabels } from './options.js';
import { sourceToFile } from './source-image.js';
import type { ToolPlugins } from './tools.js';

interface PanelHost {
  readonly panelHost: HTMLElement;
}

/** What the editor is built from. Tests swap parts that need a real browser. */
export interface EditorDependencies {
  sourceToFile(src: string | Blob | File): Promise<File>;
  loadImage(src: string | Blob | File): Promise<LoadedImage>;
  encodeSourceImage(source: SourceImage, options: EncodeOptions): Promise<File>;
  createCropPlugin(
    options: PanelHost & {
      presets: readonly CropPreset[];
      presetFilter: CropPresetFilter | undefined;
      toolbarHost: HTMLElement;
    },
  ): UtilityPlugin<CropState>;
  createRotatePlugin(): UtilityPlugin<RotateState>;
  createFlipPlugin(): UtilityPlugin<FlipState>;
  createFinetunePlugin(options: PanelHost): UtilityPlugin<FinetuneState>;
  createFilterPlugin(options: PanelHost): UtilityPlugin<FinetuneState>;
  createAnnotatePlugin(options: PanelHost): UtilityPlugin<AnnotateState>;
  createStickerPlugin(options: PanelHost & { siteScope: string }): UtilityPlugin<AnnotateState>;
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
  options: EditorOptions,
  hosts: { readonly panel: HTMLElement; readonly toolbar: HTMLElement },
): ToolPlugins {
  const panelHost = hosts.panel;
  return {
    crop: dependencies.createCropPlugin({
      presets: options.cropSelectPresetOptions ?? DEFAULT_CROP_PRESETS,
      presetFilter: options.cropSelectPresetFilter,
      panelHost,
      toolbarHost: hosts.toolbar,
    }),
    rotate: dependencies.createRotatePlugin(),
    flip: dependencies.createFlipPlugin(),
    filter: dependencies.createFilterPlugin({ panelHost }),
    finetune: dependencies.createFinetunePlugin({ panelHost }),
    redact: dependencies.createRedactPlugin({ panelHost }),
    fill: dependencies.createFillPlugin({ panelHost }),
    frame: dependencies.createFramePlugin({ panelHost, labels: readFrameLabels(options) }),
    annotate: dependencies.createAnnotatePlugin({ panelHost }),
    sticker: dependencies.createStickerPlugin({
      panelHost,
      siteScope: getSiteScope(options.src),
    }),
    resize: dependencies.createResizePlugin({ panelHost }),
  };
}
