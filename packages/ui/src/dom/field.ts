/** A control with a small caption above it. */
export function buildField(caption: string, control: HTMLElement): HTMLElement {
  // Not a <label>: every control names itself, and some are buttons or groups.
  const field = document.createElement('div');
  field.className = 'iris-field';
  const text = document.createElement('span');
  text.className = 'iris-field-label';
  text.setAttribute('aria-hidden', 'true');
  text.textContent = caption;
  field.append(text, control);
  return field;
}

/** Keep the filled part of a slider's track up to date. Call the result after setting `value`. */
export function trackFill(range: HTMLInputElement): () => void {
  const sync = (): void => {
    const min = Number(range.min);
    const share = (range.valueAsNumber - min) / (Number(range.max) - min);
    range.style.setProperty('--iris-fill', `${share * 100}%`);
  };
  range.addEventListener('input', sync);
  sync();
  return sync;
}
