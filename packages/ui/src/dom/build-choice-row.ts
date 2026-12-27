import { revealIn } from './reveal.js';

export interface ChoiceRow<T extends string> {
  readonly container: HTMLDivElement;
  setActive(id: T): void;
}

/** A row of pill buttons where one is chosen. */
export function buildChoiceRow<T extends string>(options: {
  label: string;
  choices: ReadonlyArray<{ readonly id: T; readonly label: string }>;
  active: T;
  onSelect(id: T): void;
}): ChoiceRow<T> {
  const container = document.createElement('div');
  container.className = 'iris-choice-row';
  container.setAttribute('role', 'radiogroup');
  container.setAttribute('aria-label', options.label);
  const buttons = new Map<T, HTMLButtonElement>();
  for (const { id, label } of options.choices) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'iris-choice';
    button.dataset.choice = id;
    button.setAttribute('role', 'radio');
    button.textContent = label;
    button.addEventListener('click', () => options.onSelect(id));
    container.appendChild(button);
    buttons.set(id, button);
  }
  function setActive(active: T): void {
    for (const [id, button] of buttons) {
      button.setAttribute('aria-checked', String(id === active));
      if (id === active)
        revealIn(button.closest<HTMLElement>('.iris-finetune-choices') ?? container, button);
    }
  }
  setActive(options.active);
  return { container, setActive };
}
