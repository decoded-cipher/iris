/**
 * Build the redact panel: mode toggle, optional colour picker, the
 * per-selection coordinate inputs row, and Insert/Delete actions.
 *
 * Same panel-rhythm conventions as the annotate plugin (Phase 6.3) —
 * a toolbar of mode buttons, then a style row with colour + Insert +
 * Delete, then a slot for the coordinate inputs row mounted by the
 * mount layer.
 */

import type { RedactMode } from 'iris-editor-core';
import { expandHex, parseHex } from '../../dom/hex.js';
import { icon } from '../../icons.js';

export interface RedactPanelOptions {
  readonly initialMode: RedactMode;
  readonly initialColor: string;
  readonly canDelete: boolean;
  /** "Position and size" was pressed. */
  onPosition(anchor: HTMLElement): void;
  onSelectMode(mode: RedactMode): void;
  onColorChange(color: string): void;
  onDeleteSelected(): void;
  onInsertAtCenter(viaKeyboard: boolean): void;
}

export interface RedactPanel {
  readonly container: HTMLDivElement;
  readonly modeButtons: ReadonlyMap<RedactMode, HTMLButtonElement>;
  readonly colorInput: HTMLInputElement;
  readonly hexInput: HTMLInputElement;
  readonly insertButton: HTMLButtonElement;
  readonly positionButton: HTMLButtonElement;
  readonly deleteButton: HTMLButtonElement;
  setActiveMode(mode: RedactMode): void;
  setColor(color: string): void;
  setCanDelete(canDelete: boolean): void;
}

const MODE_DEFS: ReadonlyArray<{ id: RedactMode; label: string }> = [
  { id: 'pixelate', label: 'Pixelate' },
  { id: 'blur', label: 'Blur' },
  { id: 'solid', label: 'Solid fill' },
];

export function buildRedactPanel(options: RedactPanelOptions): RedactPanel {
  const container = document.createElement('div');
  container.className = 'iris-redact-panel';
  container.setAttribute('role', 'group');
  container.setAttribute('aria-label', 'Redact');

  // ----- Mode toolbar -----
  const toolbar = document.createElement('div');
  toolbar.className = 'iris-redact-toolbar';
  toolbar.setAttribute('role', 'radiogroup');
  toolbar.setAttribute('aria-label', 'Redaction mode');

  const modeButtons = new Map<RedactMode, HTMLButtonElement>();
  for (const def of MODE_DEFS) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'iris-redact-mode';
    button.dataset.mode = def.id;
    button.setAttribute('role', 'radio');
    button.setAttribute('aria-checked', def.id === options.initialMode ? 'true' : 'false');
    button.setAttribute('aria-label', `${def.label} redaction`);
    button.title = def.label;
    button.textContent = def.label;
    button.addEventListener('click', () => options.onSelectMode(def.id));
    toolbar.appendChild(button);
    modeButtons.set(def.id, button);
  }

  // ----- Style row -----
  const styleRow = document.createElement('div');
  styleRow.className = 'iris-redact-style-row';

  // Only Solid fill has a colour; CSS hides these while they are disabled.
  const colorInput = document.createElement('input');
  colorInput.type = 'color';
  colorInput.className = 'iris-redact-color';
  colorInput.value = expandHex(options.initialColor);
  colorInput.setAttribute('aria-label', 'Solid fill colour (visual picker)');
  colorInput.addEventListener('change', () => options.onColorChange(colorInput.value));

  const hexInput = document.createElement('input');
  hexInput.type = 'text';
  hexInput.className = 'iris-redact-hex';
  hexInput.value = expandHex(options.initialColor);
  hexInput.maxLength = 7;
  hexInput.spellcheck = false;
  hexInput.autocomplete = 'off';
  hexInput.setAttribute('aria-label', 'Solid fill hex code');
  hexInput.setAttribute('placeholder', '#000000');
  hexInput.addEventListener('change', () => {
    const value = hexInput.value.trim();
    const normalised = parseHex(value);
    if (normalised) {
      hexInput.value = normalised;
      options.onColorChange(normalised);
    } else {
      hexInput.value = colorInput.value;
    }
  });

  const insertButton = document.createElement('button');
  insertButton.type = 'button';
  insertButton.className = 'iris-redact-insert';
  insertButton.innerHTML = `${icon('plus')}<span>Insert</span>`;
  insertButton.setAttribute('aria-label', 'Insert redaction region at image centre');
  insertButton.title = 'Insert at centre';
  // A key press reports no click count.
  insertButton.addEventListener('click', (event) => options.onInsertAtCenter(event.detail === 0));

  const deleteButton = document.createElement('button');
  deleteButton.type = 'button';
  deleteButton.className = 'iris-redact-delete';
  deleteButton.innerHTML = `${icon('delete')}<span>Delete</span>`;
  deleteButton.setAttribute('aria-label', 'Delete selected redaction region');
  deleteButton.title = 'Delete (Del)';
  deleteButton.disabled = !options.canDelete;
  deleteButton.addEventListener('click', () => options.onDeleteSelected());

  const positionButton = document.createElement('button');
  positionButton.type = 'button';
  positionButton.className = 'iris-redact-position';
  positionButton.innerHTML = `${icon('position')}<span>Position</span>`;
  positionButton.setAttribute('aria-label', 'Position and size');
  positionButton.setAttribute('aria-haspopup', 'dialog');
  positionButton.title = 'Position and size';
  positionButton.disabled = !options.canDelete;
  positionButton.addEventListener('click', () => options.onPosition(positionButton));

  const colorGroup = document.createElement('div');
  colorGroup.className = 'iris-redact-color-group';
  colorGroup.appendChild(colorInput);
  colorGroup.appendChild(hexInput);

  const buttonGroup = document.createElement('div');
  buttonGroup.className = 'iris-redact-button-group';
  buttonGroup.appendChild(insertButton);
  buttonGroup.appendChild(positionButton);
  buttonGroup.appendChild(deleteButton);

  styleRow.appendChild(colorGroup);
  styleRow.appendChild(buttonGroup);

  const controls = document.createElement('div');
  controls.className = 'iris-panel-controls';
  controls.append(styleRow);
  const note = document.createElement('p');
  note.className = 'iris-panel-hint';
  note.textContent = 'Saves a new picture. The original file stays on your site.';
  container.append(note, controls, toolbar);

  function setActiveMode(mode: RedactMode): void {
    for (const [id, button] of modeButtons) {
      button.setAttribute('aria-checked', id === mode ? 'true' : 'false');
      button.classList.toggle('iris-redact-mode--active', id === mode);
    }
    const isSolid = mode === 'solid';
    colorInput.disabled = !isSolid;
    hexInput.disabled = !isSolid;
  }

  function setColor(color: string): void {
    const target = expandHex(color);
    if (colorInput.value !== target) colorInput.value = target;
    if (hexInput.value.toLowerCase() !== target.toLowerCase()) hexInput.value = target;
  }

  function setCanDelete(canDelete: boolean): void {
    deleteButton.disabled = !canDelete;
    positionButton.disabled = !canDelete;
  }

  setActiveMode(options.initialMode);

  return {
    container,
    modeButtons,
    colorInput,
    hexInput,
    insertButton,
    positionButton,
    deleteButton,
    setActiveMode,
    setColor,
    setCanDelete,
  };
}
