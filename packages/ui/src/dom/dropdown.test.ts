/* @vitest-environment jsdom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createKit } from '../kit.js';
import { buildDropdown } from './dropdown.js';
import { openNestedModal } from './nested-modal.js';

const ITEMS = [
  { value: 'none', label: 'None' },
  { value: 'arrow', label: 'Arrow' },
  { value: 'circle', label: 'Circle' },
  { value: 'bar', label: 'Bar' },
] as const;

function setup() {
  const onChange = vi.fn();
  const dropdown = buildDropdown({
    kit: createKit(),
    label: 'Line end',
    items: ITEMS,
    value: 'arrow',
    onChange,
  });
  document.body.appendChild(dropdown.button);
  return { ...dropdown, onChange };
}
const list = () => document.querySelector('.iris-dropdown-list');
const active = () => document.querySelector<HTMLElement>('.is-active')?.dataset.value;
const row = (value: string) =>
  document.querySelector<HTMLElement>(`.iris-dropdown-item[data-value="${value}"]`);
const press = (key: string) =>
  (document.activeElement ?? document.body).dispatchEvent(
    new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
  );

beforeEach(() => document.body.replaceChildren());
afterEach(() => press('Escape'));

describe('buildDropdown', () => {
  it('opens on the current choice, and picking another closes it', () => {
    const { button, onChange } = setup();
    button.click();
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(active()).toBe('arrow');
    row('circle')?.click();
    expect(onChange).toHaveBeenCalledExactlyOnceWith('circle');
    expect(button.textContent).toBe('Circle');
    expect(list()).toBeNull();
  });

  it('works with only the keyboard, and Escape changes nothing', () => {
    const { button, onChange } = setup();
    button.focus();
    press('ArrowDown');
    press('ArrowDown');
    expect(button.getAttribute('aria-activedescendant')).toBe(row('circle')?.id);
    press('Escape');
    expect(list()).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
    press('ArrowDown');
    press('b');
    expect(active()).toBe('bar');
    press('Enter');
    expect(onChange).toHaveBeenCalledExactlyOnceWith('bar');
    expect(document.activeElement).toBe(button);
  });

  it('marks the current row only for the keyboard', () => {
    const { button } = setup();
    const isMarked = () => list()?.hasAttribute('data-keys');
    const click = (detail: number) =>
      button.dispatchEvent(new MouseEvent('click', { bubbles: true, detail }));
    click(1);
    expect(isMarked()).toBe(false);
    press('ArrowDown');
    expect(isMarked()).toBe(true);
    row('bar')?.dispatchEvent(
      Object.assign(new MouseEvent('pointermove', { bubbles: true }), { pointerType: 'mouse' }),
    );
    expect(isMarked()).toBe(false);
    press('Escape');
    // Enter on the button.
    click(0);
    expect(isMarked()).toBe(true);
  });

  it('closes on a press elsewhere without choosing', () => {
    const { button, onChange } = setup();
    button.click();
    document.querySelector<HTMLElement>('.iris-dropdown-overlay')?.click();
    expect(list()).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("can't pick a greyed-out choice", () => {
    const { button, disable, onChange } = setup();
    disable('circle', 'Not in this browser');
    button.click();
    expect(row('circle')?.textContent).toContain('Not in this browser');
    row('circle')?.click();
    expect(onChange).not.toHaveBeenCalled();
    expect(list()).not.toBeNull();
  });

  it('inside a panel, Escape closes the list first', () => {
    const { button } = setup();
    const onClose = vi.fn();
    openNestedModal({
      kit: createKit(),
      host: document.body,
      title: 'Settings',
      body: button,
      onClose,
    });
    button.click();
    press('Escape');
    expect(list()).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
    press('Escape');
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('can be closed from code, open or not', () => {
    const { button, close } = setup();
    close();
    button.click();
    close();
    expect(list()).toBeNull();
    expect(button.getAttribute('aria-expanded')).toBe('false');
  });

  it('leaves the keys alone after its editor is gone', () => {
    const { button } = setup();
    button.click();
    document.body.replaceChildren();
    const onClose = vi.fn();
    openNestedModal({
      kit: createKit(),
      host: document.body,
      title: 'Settings',
      body: document.createElement('div'),
      onClose,
    });
    press('Escape');
    expect(onClose).toHaveBeenCalledOnce();
  });
});
