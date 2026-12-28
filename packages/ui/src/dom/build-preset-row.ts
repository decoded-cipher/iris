import type { CropPreset } from 'iris-editor-core';

export interface PresetRowElements {
  readonly container: HTMLDivElement;
  readonly buttons: readonly HTMLButtonElement[];
}

/** Build the aspect-ratio preset row. `activeIndex` indexes into the visible presets passed in. */
export function buildPresetRow(
  visiblePresets: readonly CropPreset[],
  activeIndex: number,
  onSelect: (visibleIndex: number, preset: CropPreset) => void,
): PresetRowElements {
  const container = document.createElement('div');
  container.className = 'iris-preset-row';
  container.setAttribute('role', 'radiogroup');
  container.setAttribute('aria-label', 'Crop aspect ratio');

  const buttons: HTMLButtonElement[] = [];
  visiblePresets.forEach((preset, index) => {
    const [ratio, label] = preset;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'iris-preset-button';
    button.append(ratioIcon(ratio), label);
    button.setAttribute('role', 'radio');
    button.setAttribute('aria-checked', index === activeIndex ? 'true' : 'false');
    button.dataset.presetIndex = String(index);
    button.addEventListener('click', () => onSelect(index, preset));
    container.appendChild(button);
    buttons.push(button);
  });

  return { container, buttons };
}

/** A small solid block in the preset's shape; a dashed square for a free crop. */
function ratioIcon(ratio: number | undefined): HTMLSpanElement {
  const icon = document.createElement('span');
  icon.className = 'iris-shape-ratio';
  icon.setAttribute('aria-hidden', 'true');
  if (ratio === undefined) icon.dataset.free = '';
  else {
    icon.style.setProperty('--iris-ratio-width', `${Math.round(14 * Math.min(1, ratio))}px`);
    icon.style.setProperty('--iris-ratio-height', `${Math.round(14 / Math.max(1, ratio))}px`);
  }
  return icon;
}

/** Update the active state of an existing preset row in place. */
export function setActivePresetButton(
  buttons: readonly HTMLButtonElement[],
  activeIndex: number,
): void {
  buttons.forEach((button, index) => {
    button.setAttribute('aria-checked', index === activeIndex ? 'true' : 'false');
  });
}
