/** The bar by the selected area: copy, delete, and how the area is hidden. */

import {
  type RedactMode,
  type RedactRegion,
  type RedactState,
  type Store,
  setRedactCurrentColor,
  setRedactCurrentMode,
  setRedactRegionColor,
  setRedactRegionMode,
  type Viewport,
} from 'iris-editor-core';
import { selectionBounds } from '../../dom/box-handles.js';
import { buildColorButton } from '../../dom/color-button.js';
import { buildFloatBar } from '../../dom/float-bar.js';
import { keyboardOnly } from '../../dom/keyboard-only.js';
import { selectedBoxOf } from './selection.js';

const MODES: ReadonlyArray<{ readonly id: RedactMode; readonly label: string }> = [
  { id: 'pixelate', label: 'Pixelate' },
  { id: 'blur', label: 'Blur' },
  { id: 'solid', label: 'Solid fill' },
];

export interface RegionBarOptions {
  readonly stage: HTMLElement;
  readonly store: Store<RedactState>;
  commit(): void;
  onDuplicate(): void;
  onDelete(): void;
  /** "Position and size" was pressed. */
  onPosition(anchor: HTMLElement): void;
  /** The bar is hiding while it holds focus: focus a control that stays. */
  moveFocusOut(): void;
}

export interface RegionBar {
  readonly positionButton: HTMLButtonElement;
  update(region: RedactRegion | null, viewport: Viewport): void;
  destroy(): void;
}

export function buildRegionBar(options: RegionBarOptions): RegionBar {
  const { stage, store, commit } = options;
  const bar = buildFloatBar(stage, 'Hidden area');

  /** Apply to the selected area, and to the ones drawn after it. */
  function change(apply: (state: RedactState, id: string) => RedactState): void {
    store.update((current) =>
      current.selectedId === null ? current : apply(current, current.selectedId),
    );
  }

  const main = bar.addGroup();
  bar.addButton(main, 'duplicate', 'Duplicate', options.onDuplicate);
  const position = keyboardOnly(
    bar.addButton(main, 'position', 'Position and size', () => options.onPosition(position)),
  );
  position.setAttribute('aria-haspopup', 'dialog');
  bar.addButton(main, 'delete', 'Delete', options.onDelete);

  const how = bar.addGroup();
  how.setAttribute('role', 'group');
  how.setAttribute('aria-label', 'How it is hidden');
  const modeButtons = MODES.map(({ id, label }) => {
    const button = bar.addButton(how, id, label, () => {
      change((state, selected) =>
        setRedactRegionMode(setRedactCurrentMode(state, id), selected, id),
      );
      commit();
    });
    return { id, button };
  });
  const color = buildColorButton<string>({
    label: 'Fill color',
    value: store.get().currentColor,
    seeThrough: false,
    onChange(value, done) {
      change((state, selected) =>
        setRedactRegionColor(setRedactCurrentColor(state, value), selected, value),
      );
      if (done) commit();
    },
  });
  how.append(color.button);

  return {
    positionButton: position,
    update(region, viewport) {
      const { container } = bar;
      if (!region) {
        if (container.contains(document.activeElement)) options.moveFocusOut();
        color.close();
        container.hidden = true;
        return;
      }
      container.hidden = false;
      for (const { id, button } of modeButtons) {
        button.setAttribute('aria-pressed', String(id === region.mode));
      }
      color.button.hidden = region.mode !== 'solid';
      color.set(region.color);
      bar.place(selectionBounds(selectedBoxOf(region), viewport));
    },
    destroy() {
      color.close();
      bar.container.remove();
    },
  };
}
