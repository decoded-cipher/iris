import { type AnnotateTool, defaultStylePalette, type StylePalette } from 'iris-editor-core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createKit } from '../../kit.js';
import { buildAnnotatePanel } from './panel.js';
import { fieldsFor } from './style-fields.js';

const STYLE = defaultStylePalette(1, 40);

function build(initialTool: AnnotateTool = 'select') {
  const onStyle = vi.fn<(change: Partial<StylePalette>, done: boolean) => void>();
  const events: { insert: unknown[] } = { insert: [] };
  const panel = buildAnnotatePanel({
    kit: createKit(),
    initialTool,
    unit: 2,
    fontPercent: 10,
    onSelectTool: () => {},
    onStyle,
    onInsertAtCenter: () => events.insert.push(true),
  });
  document.body.append(panel.container);
  panel.show(fieldsFor(initialTool, null), STYLE);
  return { panel, events, onStyle };
}

function shownCaptions(container: HTMLElement): string[] {
  return [...container.querySelectorAll<HTMLElement>('.iris-field')]
    .filter((field) => !field.closest('[hidden]'))
    .map((field) => field.querySelector('.iris-field-label')?.textContent ?? '');
}

function button(name: string): HTMLButtonElement {
  const found = [...document.querySelectorAll<HTMLButtonElement>('button')].find(
    (each) =>
      !each.closest('[hidden]') &&
      (each.getAttribute('aria-label') ?? each.textContent ?? '').startsWith(name),
  );
  if (!found) throw new Error(`no button "${name}"`);
  return found;
}

afterEach(() => document.body.replaceChildren());

describe('annotate panel — controls', () => {
  it('shows only what the tool can use', () => {
    const { panel } = build('freehand');
    expect(shownCaptions(panel.container)).toEqual(['line color', 'line width']);
    panel.show(fieldsFor('rect', null), STYLE);
    expect(shownCaptions(panel.container)).toEqual([
      'fill color',
      'line color',
      'line width',
      'corner radius',
    ]);
    panel.show(fieldsFor('eraser', null), STYLE);
    expect(shownCaptions(panel.container)).toEqual([]);
  });

  it('gives sizes in pixels of the picture', () => {
    const { panel, onStyle } = build('freehand');
    button('Line width').click();
    document.querySelector<HTMLElement>('.iris-dropdown-item[data-value="35"]')?.click();
    expect(onStyle).toHaveBeenLastCalledWith({ strokeWidth: 70 }, true);
    panel.show(fieldsFor('text', null), STYLE);
    button('Font size').click();
    document.querySelector<HTMLElement>('.iris-dropdown-item[data-value="8"]')?.click();
    expect(onStyle).toHaveBeenLastCalledWith({ fontSize: 80 }, true);
  });

  it('gives a box without an outline one when a line colour is chosen', () => {
    const { onStyle } = build('rect');
    button('Line color').click();
    button('Red').click();
    expect(onStyle).toHaveBeenLastCalledWith({ outlineColor: '#ff4136', outlineWidth: 20 }, true);
  });

  it('closes its pop-ups', () => {
    const { panel } = build('freehand');
    button('Line color').click();
    expect(document.querySelector('.iris-color-popover')).not.toBeNull();
    panel.closePopovers();
    expect(document.querySelector('.iris-color-popover')).toBeNull();
  });
});

describe('annotate panel — keyboard placement Insert button', () => {
  it('has a labelled Insert button', () => {
    const { panel } = build('rect');
    const insert = panel.insertButton;
    expect(insert).toBeTruthy();
    expect(insert.getAttribute('aria-label')).toBe('Insert annotation at image centre');
    expect(insert.disabled).toBe(false);
  });

  it('disables the Insert button when the active tool is select', () => {
    const { panel } = build('select');
    expect(panel.insertButton.disabled).toBe(true);
  });

  it.each(['freehand', 'highlight'] as const)(
    'disables the Insert button for %s (pointer-only tools)',
    (tool) => {
      const { panel } = build(tool);
      expect(panel.insertButton.disabled).toBe(true);
    },
  );

  it.each(['rect', 'ellipse', 'arrow', 'text'] as const)(
    'enables Insert for the keyboard-placeable tool: %s',
    (tool) => {
      const { panel } = build(tool);
      expect(panel.insertButton.disabled).toBe(false);
    },
  );

  it('toggles Insert disabled state when setActiveTool changes', () => {
    const { panel } = build('select');
    expect(panel.insertButton.disabled).toBe(true);
    panel.setActiveTool('rect');
    expect(panel.insertButton.disabled).toBe(false);
    panel.setActiveTool('freehand');
    expect(panel.insertButton.disabled).toBe(true);
  });

  it('fires onInsertAtCenter when clicked', () => {
    const { panel, events } = build('rect');
    panel.insertButton.click();
    expect(events.insert).toEqual([true]);
  });
});
