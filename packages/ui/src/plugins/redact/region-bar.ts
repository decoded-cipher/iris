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
import { SELECTION_TEXT } from '../../dom/text.js';
import type { Kit } from '../../kit.js';
import { selectedBoxOf } from './selection.js';
import { REDACT_TEXT } from './text.js';

const MODES: ReadonlyArray<RedactMode> = ['pixelate', 'blur', 'solid'];

export interface RegionBarOptions {
  readonly kit: Kit;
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
  const { kit, stage, store, commit } = options;
  const text = kit.text(REDACT_TEXT);
  const words = kit.text(SELECTION_TEXT);
  const bar = buildFloatBar(kit, stage, words.hiddenArea);

  /** Apply to the selected area, and to the ones drawn after it. */
  function change(apply: (state: RedactState, id: string) => RedactState): void {
    store.update((current) =>
      current.selectedId === null ? current : apply(current, current.selectedId),
    );
  }

  const main = bar.addGroup();
  bar.addButton(main, 'duplicate', words.duplicate, options.onDuplicate);
  const position = keyboardOnly(
    bar.addButton(main, 'position', words.position, () => options.onPosition(position)),
  );
  position.setAttribute('aria-haspopup', 'dialog');
  bar.addButton(main, 'delete', words.delete, options.onDelete);

  const how = bar.addGroup();
  how.setAttribute('role', 'group');
  how.setAttribute('aria-label', text.how);
  const modeButtons = MODES.map((id) => {
    const button = bar.addButton(how, id, text[id], () => {
      change((state, selected) =>
        setRedactRegionMode(setRedactCurrentMode(state, id), selected, id),
      );
      commit();
    });
    return { id, button };
  });
  const color = buildColorButton<string>({
    kit,
    label: text.color,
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
