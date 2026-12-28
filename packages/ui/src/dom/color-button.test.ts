import { afterEach, expect, it, vi } from 'vitest';
import { createKit } from '../kit.js';
import { buildColorButton } from './color-button.js';

function build(value: string | null = '#2ecc40') {
  const onChange = vi.fn<(color: string | null, done: boolean) => void>();
  const color = buildColorButton<string | null>({
    kit: createKit(),
    label: 'Fill color',
    value,
    seeThrough: true,
    onChange,
  });
  document.body.append(color.button);
  return { color, onChange };
}

function type(input: HTMLInputElement, text: string): void {
  input.value = text;
  input.dispatchEvent(new Event('change'));
}

afterEach(() => document.body.replaceChildren());

it('marks the current colour, and applies a pick', () => {
  const { color, onChange } = build();
  color.button.click();
  const popover = document.querySelector('.iris-color-popover');
  const checked = popover?.querySelector('[role="radio"][aria-checked="true"]');
  expect(checked?.getAttribute('aria-label')).toBe('Green');
  popover?.querySelector<HTMLButtonElement>('[aria-label="Transparent"]')?.click();
  expect(onChange).toHaveBeenLastCalledWith(null, true);
  expect(color.button.getAttribute('aria-label')).toBe('Fill color, Transparent');
  color.close();
  expect(document.querySelector('.iris-color-popover')).toBeNull();
});

it('accepts short, long and see-through codes, and puts back anything else', () => {
  const { color, onChange } = build();
  type(color.hexInput, '#abc');
  expect(onChange).toHaveBeenLastCalledWith('#aabbcc', true);
  type(color.hexInput, '#ff330080');
  expect(onChange).toHaveBeenLastCalledWith('#ff330080', true);
  type(color.hexInput, 'not a colour');
  expect(onChange).toHaveBeenCalledTimes(2);
  expect(color.hexInput.value).toBe('#ff330080');
});

it('never gives a see-through colour where it has to cover', () => {
  const onChange = vi.fn<(color: string, done: boolean) => void>();
  const color = buildColorButton<string>({
    kit: createKit(),
    label: 'Fill color',
    value: '#000000',
    seeThrough: false,
    onChange,
  });
  type(color.hexInput, '#ff330080');
  expect(onChange).toHaveBeenLastCalledWith('#ff3300', true);
  expect(color.swatches.some((swatch) => swatch.dataset.color === 'none')).toBe(false);
});

it('keeps the hue while the colour is dragged through grey', () => {
  const { color, onChange } = build('#0074d9');
  color.button.click();
  const area = document.querySelector<HTMLElement>('.iris-color-area');
  const press = (key: string, times: number): void => {
    for (let i = 0; i < times; i++) {
      area?.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
      color.set(onChange.mock.lastCall?.[0] ?? null);
    }
  };
  press('ArrowLeft', 60);
  press('ArrowRight', 60);
  const last = onChange.mock.lastCall?.[0] ?? '';
  expect(Number.parseInt(last.slice(5, 7), 16)).toBeGreaterThan(
    Number.parseInt(last.slice(1, 3), 16),
  );
});
