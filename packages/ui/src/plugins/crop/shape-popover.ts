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
} from 'iris-editor-core';
import { buildPresetRow, setActivePresetButton } from '../../dom/build-preset-row.js';
import { setIconText } from '../../dom/icon-text.js';
import { type NestedModalHandle, openNestedModal } from '../../dom/nested-modal.js';
import { buildToggle } from '../../dom/toggle.js';
import type { Kit } from '../../kit.js';
import { buildCropDimensionsRow } from './dimensions.js';
import { CROP_TEXT } from './text.js';

type Side = 'landscape' | 'portrait';

const SIDES: readonly Side[] = ['landscape', 'portrait'];

const isOnSide = ([ratio]: CropPreset, side: Side): boolean =>
  ratio === undefined || (side === 'landscape' ? ratio >= 1 : ratio <= 1);

/** "Crop shape": the ratio presets, wide or tall, with switches and exact numbers under More. */
export function openShapePopover(options: {
  kit: Kit;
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
  const { kit, store, presets } = options;
  const text = kit.text(CROP_TEXT);
  const visible = filterPresets(presets, options.presetFilter);

  const body = document.createElement('div');
  body.className = 'iris-shape-popover-body';
  const ratioNow = store.get().aspectRatio ?? store.get().rect.width / store.get().rect.height;
  let side: Side = ratioNow < 1 ? 'portrait' : 'landscape';
  const row = buildPresetRow(kit, visible, -1, (_index, preset) => {
    options.onPreset(presets.indexOf(preset));
    handle.close();
  });

  const sides = document.createElement('div');
  sides.className = 'iris-shape-sides';
  sides.setAttribute('role', 'group');
  sides.setAttribute('aria-label', text.orientation);
  const sideButtons = SIDES.map((id) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'iris-shape-side';
    button.dataset.side = id;
    button.title = text[id];
    button.setAttribute('aria-label', button.title);
    button.innerHTML = kit.icon('check', { 'stroke-width': 3 });
    button.addEventListener('click', () => turnTo(id));
    sides.appendChild(button);
    return button;
  });
  // Only when there is something on both sides to choose from.
  sides.hidden = !SIDES.every((id) =>
    visible.some(([ratio]) => ratio !== undefined && ratio !== 1 && isOnSide([ratio, ''], id)),
  );

  function showSide(): void {
    for (const button of sideButtons) {
      button.setAttribute('aria-pressed', String(button.dataset.side === side));
    }
    row.buttons.forEach((button, index) => {
      const preset = visible[index];
      button.hidden = !sides.hidden && preset !== undefined && !isOnSide(preset, side);
    });
  }

  /** Show the other list, and turn the shape in use with it. */
  function turnTo(next: Side): void {
    if (next === side) return;
    side = next;
    showSide();
    const ratio = store.get().aspectRatio;
    if (ratio === undefined || ratio === 1) return;
    const turned = visible.find(
      ([other]) => other !== undefined && Math.abs(other * ratio - 1) < 0.001,
    );
    if (turned) options.onPreset(presets.indexOf(turned));
  }
  showSide();

  const dimensions = buildCropDimensionsRow({
    kit,
    initial: store.get().rect,
    bounds: cropBounds(store.get()),
    onCommit: (next) => {
      options.onRect(next);
      dimensions.sync(store.get().rect);
    },
  });
  const room = buildToggle(text.room, (on) => options.onCrop(setCropRoom(store.get(), on)));
  const round = buildToggle(text.round, (on) => options.onCrop(setCropRound(store.get(), on)));
  const switches = document.createElement('div');
  // The page can have a button for the first.
  if (!kit.choices.crop.boundary) switches.append(room.row);
  switches.append(round.row);
  const extras = document.createElement('div');
  extras.className = 'iris-shape-extras';
  extras.hidden = true;
  extras.append(switches, dimensions.container);

  const more = document.createElement('button');
  more.type = 'button';
  more.className = 'iris-shape-more';
  setIconText(more, kit.icon('more'), text.more);
  more.setAttribute('aria-expanded', 'false');
  more.addEventListener('click', () => {
    extras.hidden = false;
    more.hidden = true;
    row.container.hidden = true;
    sides.hidden = true;
    extras.querySelector('input')?.focus({ preventScroll: true });
  });
  body.append(sides, row.container, more, extras);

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
    kit,
    host: options.host,
    anchor: options.anchor,
    title: text.shape,
    showCloseButton: false,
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
