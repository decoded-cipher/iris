import {
  FINETUNE_KEYS,
  FINETUNE_MAX,
  FINETUNE_MIN,
  FINETUNE_STEP,
  type FinetuneKey,
  type FinetuneState,
} from 'iris-editor-core';
import { buildChoiceRow } from '../../dom/build-choice-row.js';
import { buildDial, type Dial } from '../../dom/build-dial.js';
import { revealIn } from '../../dom/reveal.js';
import { stackControls } from '../../dom/stack-controls.js';
import type { Kit } from '../../kit.js';
import { FINETUNE_TEXT } from './text.js';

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
  kit: Kit;
  state: FinetuneState;
  onInput(key: FinetuneKey, value: number): void;
  onCommit(): void;
}): FinetunePanel {
  const text = options.kit.text(FINETUNE_TEXT);
  const container = document.createElement('div');
  container.className = 'iris-finetune-panel';
  container.setAttribute('role', 'group');
  container.setAttribute('aria-label', text.adjustments);

  const dials = new Map<FinetuneKey, Dial>();
  for (const key of FINETUNE_KEYS) {
    const dial = buildDial({
      label: text[key],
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
  }

  const choices = buildChoiceRow<FinetuneKey>({
    label: text.adjustment,
    choices: FINETUNE_KEYS.map((key) => ({ id: key, label: text[key] })),
    active: lastShown,
    onSelect: show,
  });
  const row = document.createElement('div');
  row.className = 'iris-finetune-choices iris-strip';
  row.appendChild(choices.container);
  const controls = [...dials.values()].map((dial) => dial.container);
  stackControls(options.kit, container, controls, row);

  function show(key: FinetuneKey): void {
    lastShown = key;
    for (const [id, dial] of dials) dial.container.hidden = id !== key;
    choices.setActive(key);
  }
  show(lastShown);

  function sync(state: FinetuneState): void {
    for (const [key, dial] of dials) dial.setValue(state[key]);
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
