import { describe, expect, it } from 'vitest';
import { buildAnnotatePanel } from './panel.js';

const initialStyle = {
  color: '#34c759',
  strokeWidth: 4,
  highlightColor: '#ffeb3b',
  fillColor: 'transparent',
  fontSize: 24,
  fontFamily: 'system',
  fontWeight: 'normal' as const,
  fontStyle: 'normal' as const,
  textAlign: 'left' as const,
  arrowStart: 'none' as const,
  arrowEnd: 'arrow' as const,
};

function build(
  initialTool:
    | 'select'
    | 'rect'
    | 'ellipse'
    | 'arrow'
    | 'text'
    | 'freehand'
    | 'highlight' = 'select',
) {
  const events: Record<string, unknown[]> = {
    color: [],
    stroke: [],
    tool: [],
    insert: [],
    fontFamily: [],
    fontSize: [],
    bold: [],
    italic: [],
    align: [],
  };
  const panel = buildAnnotatePanel({
    initialTool,
    initialStyle,
    onSelectTool: (tool) => events.tool?.push(tool),
    onColorChange: (color) => events.color?.push(color),
    onStrokeWidthChange: (w) => events.stroke?.push(w),
    onFontFamilyChange: (f) => events.fontFamily?.push(f),
    onFontSizeChange: (s) => events.fontSize?.push(s),
    onToggleBold: () => events.bold?.push(true),
    onToggleItalic: () => events.italic?.push(true),
    onAlignChange: (a) => events.align?.push(a),
    onArrowEndChange: () => {},
    onInsertAtCenter: () => events.insert?.push(true),
  });
  return { panel, events };
}

describe('annotate panel — hex code input', () => {
  it('shows the current colour in the hex field', () => {
    const { panel } = build();
    expect(panel.hexInput.getAttribute('aria-label')).toBe('Colour hex code');
    expect(panel.hexInput.value.toLowerCase()).toBe('#34c759');
  });

  it('commits a typed valid #rrggbb value via the change event', () => {
    const { panel, events } = build();
    const hex = panel.hexInput;
    hex.value = '#ff3300';
    hex.dispatchEvent(new Event('change'));
    expect(events.color).toEqual(['#ff3300']);
  });

  it('expands #rgb shorthand to #rrggbb on commit', () => {
    const { panel, events } = build();
    const hex = panel.hexInput;
    hex.value = '#abc';
    hex.dispatchEvent(new Event('change'));
    expect(events.color).toEqual(['#aabbcc']);
  });

  it('rejects malformed input and restores the last valid hex without firing the handler', () => {
    const { panel, events } = build();
    const hex = panel.hexInput;
    hex.value = 'not a colour';
    hex.dispatchEvent(new Event('change'));
    expect(events.color).toEqual([]);
    // The seed colour stays visible; bad input is cleared.
    expect(hex.value.toLowerCase()).toBe('#34c759');
  });
});

describe('annotate panel — colour button', () => {
  it('opens a popover of colours, marks the current one, and applies a pick', () => {
    const { panel, events } = build('rect');
    document.body.append(panel.container);
    panel.colorButton.click();
    const popover = document.querySelector('.iris-color-popover');
    const checked = popover?.querySelector('[aria-checked="true"]');
    expect(checked?.getAttribute('aria-label')).toBe('Green');
    popover?.querySelector<HTMLButtonElement>('[aria-label="Red"]')?.click();
    expect(events.color).toEqual(['#ff3b30']);
    expect(panel.colorButton.getAttribute('aria-label')).toBe('Colour, Red');
    panel.closePopovers();
    expect(document.querySelector('.iris-color-popover')).toBeNull();
    panel.container.remove();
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

describe('annotate panel — emoji/sticker selection mode', () => {
  it('emoji mode hides the colour, stroke, and text controls', () => {
    const { panel } = build('select');
    panel.setControlsMode({ text: false, emoji: true });
    const colour = panel.colorButton.parentElement;
    const width = panel.strokeRange.parentElement;
    const textRow = panel.container.querySelector<HTMLElement>('.iris-annotate-text-row');
    expect(colour?.style.display).toBe('none');
    expect(width?.style.display).toBe('none');
    expect(textRow?.style.display).toBe('none');
  });

  it('shape mode restores the colour + stroke controls', () => {
    const { panel } = build('rect');
    panel.setControlsMode({ text: false, emoji: true });
    panel.setControlsMode({ text: false, emoji: false });
    const colour = panel.colorButton.parentElement;
    const width = panel.strokeRange.parentElement;
    expect(colour?.style.display).not.toBe('none');
    expect(width?.style.display).not.toBe('none');
  });
});

describe('annotate panel — font size input', () => {
  it('commits a valid size and reverts invalid input to the last valid size, not the palette default', () => {
    const { panel, events } = build('text');
    const input = panel.fontSizeInput;

    // A valid change commits and becomes the new "last valid" value.
    input.value = '64';
    input.dispatchEvent(new Event('change'));
    expect(events.fontSize).toEqual([64]);

    // An entry below the min of 8 reverts to 64 (the current size), NOT 24.
    input.value = '3';
    input.dispatchEvent(new Event('change'));
    expect(input.value).toBe('64');
    // An entry above the max of 400 also reverts (typed input bypasses `max`).
    input.value = '9999';
    input.dispatchEvent(new Event('change'));
    expect(input.value).toBe('64');
    // No extra onFontSizeChange fired for either out-of-range entry.
    expect(events.fontSize).toEqual([64]);
  });

  it('keeps the revert target in sync when the style changes externally', () => {
    const { panel } = build('text');
    panel.setStyle({ ...initialStyle, fontSize: 120 });

    // After an external style change to 120, an invalid entry reverts to 120.
    panel.fontSizeInput.value = '0';
    panel.fontSizeInput.dispatchEvent(new Event('change'));
    expect(panel.fontSizeInput.value).toBe('120');
  });
});
