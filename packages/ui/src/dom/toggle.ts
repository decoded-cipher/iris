export interface Toggle {
  readonly row: HTMLLabelElement;
  readonly input: HTMLInputElement;
}

/** An on/off switch with its label. */
export function buildToggle(label: string, onChange: (checked: boolean) => void): Toggle {
  const row = document.createElement('label');
  row.className = 'iris-toggle';
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.setAttribute('role', 'switch');
  input.addEventListener('change', () => onChange(input.checked));
  const text = document.createElement('span');
  text.textContent = label;
  row.append(text, input);
  return { row, input };
}
