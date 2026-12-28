import {
  type CropPreset,
  type CropPresetFilter,
  type CropState,
  cropBounds,
  filterPresets,
  type Rect,
  type Store,
  setCropRoom,
  setCropRound,
} from 'inovus-iris-core';
import { buildPresetRow, setActivePresetButton } from '../../dom/build-preset-row.js';
import { type NestedModalHandle, openNestedModal } from '../../dom/nested-modal.js';
import { buildToggle } from '../../dom/toggle.js';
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
  /** A switch was turned; `crop` is the result. */
  onCrop(crop: CropState): void;
  onClose(): void;
}): NestedModalHandle {
  const { store, presets } = options;
  const visible = filterPresets(presets, options.presetFilter);

  const body = document.createElement('div');
  body.className = 'iris-shape-popover-body';
  const row = buildPresetRow(visible, -1, (_index, preset) => {
    options.onPreset(presets.indexOf(preset));
    handle.close();
  });
  const dimensions = buildCropDimensionsRow({
    initial: store.get().rect,
    bounds: cropBounds(store.get()),
    onCommit: (next) => {
      options.onRect(next);
      dimensions.sync(store.get().rect);
    },
  });
  const room = buildToggle('Space around the picture', (on) =>
    options.onCrop(setCropRoom(store.get(), on)),
  );
  const round = buildToggle('Round', (on) => options.onCrop(setCropRound(store.get(), on)));
  const switches = document.createElement('div');
  switches.append(room.row, round.row);
  body.append(row.container, switches, dimensions.container);

  function sync(state: CropState): void {
    const active = presets[state.activePresetIndex];
    setActivePresetButton(row.buttons, active ? visible.indexOf(active) : -1);
    dimensions.setBounds(cropBounds(state));
    dimensions.sync(state.rect);
    room.input.checked = state.room;
    round.input.checked = state.round;
  }
  sync(store.get());
  const unsubscribe = store.subscribe(sync);

  options.anchor.setAttribute('aria-expanded', 'true');
  const handle = openNestedModal({
    host: options.host,
    anchor: options.anchor,
    title: 'Crop shape',
    body,
    variant: 'iris-shape-popover',
    onClose: () => {
      options.anchor.setAttribute('aria-expanded', 'false');
      unsubscribe();
      options.onClose();
    },
  });
  return handle;
}
