import {
  FINETUNE_ADJUSTMENTS,
  FINETUNE_MAX,
  FINETUNE_MIN,
  FINETUNE_STEP,
  type FinetuneKey,
  type FinetuneState,
  isFinetuneNoOp,
} from 'iris-editor-core';
import { buildChoiceRow } from '../../dom/build-choice-row.js';
import { buildDial, type Dial } from '../../dom/build-dial.js';
import { revealIn } from '../../dom/reveal.js';

export interface FinetunePanel {
  readonly container: HTMLDivElement;
  sync(state: FinetuneState): void;
  /** Scroll the open adjustment into the strip. Call once the panel is on the page. */
  revealActive(): void;
}

// Kept while the page is open, so coming back to Finetune shows the same dial.
let lastShown: FinetuneKey = 'brightness';

/** One dial per adjustment, picked from a row of names. */
export function buildFinetunePanel(options: {
  state: FinetuneState;
  onInput(key: FinetuneKey, value: number): void;
  onCommit(): void;
  onResetAll(): void;
}): FinetunePanel {
  const container = document.createElement('div');
  container.className = 'iris-finetune-panel';
  container.setAttribute('role', 'group');
  container.setAttribute('aria-label', 'Finetune adjustments');

  const dials = new Map<FinetuneKey, Dial>();
  for (const { key, label } of FINETUNE_ADJUSTMENTS) {
    const dial = buildDial({
      label,
      min: FINETUNE_MIN,
      max: FINETUNE_MAX,
      step: FINETUNE_STEP,
      tick: 5,
      value: options.state[key],
      format: (value) => String(value),
      onInput: (value) => options.onInput(key, value),
      onCommit: options.onCommit,
    });
    dials.set(key, dial);
    container.appendChild(dial.container);
  }

  const choices = buildChoiceRow<FinetuneKey>({
    label: 'Adjustment',
    choices: FINETUNE_ADJUSTMENTS.map(({ key, label }) => ({ id: key, label })),
    active: lastShown,
    onSelect: show,
  });
  const resetButton = document.createElement('button');
  resetButton.type = 'button';
  resetButton.className = 'iris-choice iris-finetune-reset';
  resetButton.textContent = 'Reset';
  resetButton.title = 'Set every adjustment to 0';
  resetButton.addEventListener('click', options.onResetAll);

  const row = document.createElement('div');
  row.className = 'iris-finetune-choices';
  row.append(choices.container, resetButton);
  container.appendChild(row);

  function show(key: FinetuneKey): void {
    lastShown = key;
    for (const [id, dial] of dials) dial.container.hidden = id !== key;
    choices.setActive(key);
  }
  show(lastShown);

  function sync(state: FinetuneState): void {
    for (const [key, dial] of dials) dial.setValue(state[key]);
    resetButton.disabled = isFinetuneNoOp(state);
  }
  sync(options.state);

  return {
    container,
    sync,
    revealActive() {
      const active = row.querySelector<HTMLElement>('[aria-checked="true"]');
      if (active) revealIn(row, active, 'auto');
    },
  };
}
