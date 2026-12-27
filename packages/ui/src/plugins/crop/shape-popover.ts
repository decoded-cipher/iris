import {
  type CropPreset,
  type CropPresetFilter,
  type CropState,
  filterPresets,
  type Rect,
  type Store,
} from '@magicpages/kalotyp-core';
import { buildPresetRow, setActivePresetButton } from '../../dom/build-preset-row.js';
import { type NestedModalHandle, openNestedModal } from '../../dom/nested-modal.js';
import { buildCropDimensionsRow } from './dimensions.js';

/** "Crop shape": the ratio presets, and exact numbers for the crop box. */
export function openShapePopover(options: {
  host: HTMLElement;
  anchor: HTMLElement;
  store: Store<CropState>;
  presets: readonly CropPreset[];
  presetFilter: CropPresetFilter | undefined;
  onPreset(index: number): void;
  onRect(rect: Rect): void;
  onClose(): void;
}): NestedModalHandle {
  const { store, presets } = options;
  const visible = filterPresets(presets, options.presetFilter);

  const body = document.createElement('div');
  body.className = 'kalotyp-shape-popover-body';
  const row = buildPresetRow(visible, -1, (_index, preset) => {
    options.onPreset(presets.indexOf(preset));
    handle.close();
  });
  const { rect, imageSize } = store.get();
  const dimensions = buildCropDimensionsRow({
    initial: rect,
    bounds: imageSize,
    onCommit: (next) => {
      options.onRect(next);
      dimensions.sync(store.get().rect);
    },
  });
  body.append(row.container, dimensions.container);

  function sync(state: CropState): void {
    const active = presets[state.activePresetIndex];
    setActivePresetButton(row.buttons, active ? visible.indexOf(active) : -1);
    dimensions.sync(state.rect);
  }
  sync(store.get());
  const unsubscribe = store.subscribe(sync);

  options.anchor.setAttribute('aria-expanded', 'true');
  const handle = openNestedModal({
    host: options.host,
    anchor: options.anchor,
    title: 'Crop shape',
    body,
    variant: 'kalotyp-shape-popover',
    onClose: () => {
      options.anchor.setAttribute('aria-expanded', 'false');
      unsubscribe();
      options.onClose();
    },
  });
  return handle;
}
