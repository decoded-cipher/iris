/** The Annotate panel: style controls for the tool or drawing in use, with the tools under them. */

import {
  type AnnotateTool,
  type ArrowEnd,
  type FontChoice,
  fontStackFor,
  isKeyboardPlaceableKind,
  type StylePalette,
  TEXT_FONTS,
  type TextAlign,
} from 'iris-editor-core';
import { buildColorButton, type ColorButton } from '../../dom/color-button.js';
import { buildDropdown, type Dropdown } from '../../dom/dropdown.js';
import { buildField } from '../../dom/field.js';
import { setIconText } from '../../dom/icon-text.js';
import { keyboardOnly } from '../../dom/keyboard-only.js';
import { buildNumberButton, type NumberButton } from '../../dom/number-button.js';
import { revealIn } from '../../dom/reveal.js';
import { stackControls } from '../../dom/stack-controls.js';
import type { IconName } from '../../icons.js';
import type { Kit } from '../../kit.js';
import { TOOL_NAMES } from '../../text.js';
import { lineEnds } from './line-ends.js';
import {
  FONT_SIZES,
  LINE_HEIGHTS,
  LINE_WIDTHS,
  type NamedSize,
  nearestSize,
  type StyleField,
} from './style-fields.js';
import { ANNOTATE_TEXT } from './text.js';

export interface AnnotatePanelOptions {
  readonly kit: Kit;
  readonly initialTool: AnnotateTool;
  /** Image pixels in one drawing unit. */
  readonly unit: number;
  /** Image pixels in one percent of font size. */
  readonly fontPercent: number;
  readonly fonts?: readonly FontChoice[] | undefined;
  onSelectTool(tool: AnnotateTool): void;
  /** `done` is false while a slider is still being dragged. */
  onStyle(change: Partial<StylePalette>, done: boolean): void;
  /**
   * Insert the active tool's default shape at the centre. Offered only for tools
   * with a default shape (`isKeyboardPlaceableKind`).
   */
  onInsertAtCenter(viaKeyboard: boolean): void;
}

export interface AnnotatePanel {
  readonly container: HTMLDivElement;
  readonly toolButtons: ReadonlyMap<AnnotateTool, HTMLButtonElement>;
  readonly insertButton: HTMLButtonElement;
  setActiveTool(tool: AnnotateTool): void;
  /** Show these controls, filled in from `style`. */
  show(fields: ReadonlyArray<StyleField>, style: StylePalette): void;
  closePopovers(): void;
  /** Scroll the active tool into the strip. Call once the panel is on the page. */
  revealActiveTool(): void;
}

const TOOLS: ReadonlyArray<{
  readonly id: AnnotateTool;
  /** What to do with it, for tools that have no controls to say so. */
  readonly hint?: 'eraserHint' | 'selectHint' | 'viewHint';
}> = [
  { id: 'view', hint: 'viewHint' },
  { id: 'freehand' },
  { id: 'eraser', hint: 'eraserHint' },
  { id: 'text' },
  { id: 'path' },
  { id: 'line' },
  { id: 'arrow' },
  { id: 'rect' },
  { id: 'ellipse' },
  { id: 'highlight' },
  { id: 'select', hint: 'selectHint' },
];

const ALIGNS = [
  { id: 'left', name: 'alignLeft' },
  { id: 'center', name: 'alignCenter' },
  { id: 'right', name: 'alignRight' },
] as const satisfies ReadonlyArray<{ id: TextAlign; name: IconName }>;

const percent = (value: number): string => `${Math.round(value * 100)}%`;

export function buildAnnotatePanel(options: AnnotatePanelOptions): AnnotatePanel {
  const { kit, unit, fontPercent, onStyle } = options;
  const text = kit.text(ANNOTATE_TEXT);
  const container = document.createElement('div');
  container.className = 'iris-annotate-panel';
  container.setAttribute('role', 'group');
  container.setAttribute('aria-label', kit.text(TOOL_NAMES).annotate);

  const toolbar = document.createElement('div');
  toolbar.className = 'iris-annotate-toolbar iris-strip';
  toolbar.setAttribute('role', 'toolbar');
  toolbar.setAttribute('aria-label', text.tools);
  const toolButtons = new Map<AnnotateTool, HTMLButtonElement>();
  for (const { id, hint } of TOOLS) {
    if (id === 'view' && !kit.choices.annotate.viewTool) continue;
    if (id === 'select' && kit.hides('select')) continue;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'iris-annotate-tool';
    button.dataset.tool = id;
    button.setAttribute('aria-label', text[id]);
    if (hint) button.setAttribute('aria-description', text[hint]);
    button.title = text[hint ?? id];
    setIconText(button, kit.icon(id, { width: 14, height: 14 }), text[id]);
    button.addEventListener('click', () => options.onSelectTool(id));
    toolbar.appendChild(button);
    toolButtons.set(id, button);
  }

  const controls = document.createElement('div');
  controls.className = 'iris-panel-controls iris-strip';
  const fields = new Map<StyleField, HTMLElement>();
  const updates: Array<(style: StylePalette) => void> = [];
  const popovers: Array<{ close(): void }> = [];

  /** Add a control; `update` fills it in from the style. */
  function add(
    field: StyleField,
    caption: string,
    control: HTMLElement,
    update: (style: StylePalette) => void,
  ): void {
    const wrapped = buildField(caption, control);
    wrapped.dataset.field = field;
    wrapped.hidden = true;
    fields.set(field, wrapped);
    controls.append(wrapped);
    updates.push(update);
  }

  /** A colour that may be transparent. */
  function areaColor(
    label: string,
    ring: boolean,
    onChange: (color: string | null, done: boolean) => void,
  ): ColorButton<string | null> {
    const color = buildColorButton<string | null>({
      kit,
      label,
      ring,
      value: null,
      seeThrough: true,
      onChange,
    });
    popovers.push(color);
    return color;
  }

  function sizes(
    label: string,
    items: ReadonlyArray<NamedSize>,
    onPick: (value: number) => void,
  ): { control: Dropdown<string>; show(value: number): void } {
    const control = buildDropdown<string>({
      kit,
      label,
      items: items.map(({ value, name }) => ({
        value: String(value),
        label: name ? text[name] : `${value}%`,
      })),
      value: String(items[0]?.value),
      onChange: (value) => onPick(Number(value)),
    });
    popovers.push(control);
    return { control, show: (value) => control.set(String(nearestSize(items, value)?.value)) };
  }

  function number(
    label: string,
    max: number,
    onChange: (value: number, done: boolean) => void,
    more: { readonly min?: number; readonly prefix?: string } = {},
  ): NumberButton {
    const button = buildNumberButton({
      kit,
      label,
      min: more.min ?? 0,
      max,
      step: 0.01,
      value: 0,
      format: percent,
      onChange,
      ...(more.prefix ? { prefix: more.prefix } : {}),
    });
    popovers.push(button);
    return button;
  }

  // A line can't be `null`: fully see-through is kept as a colour with no strength.
  const solid = (color: string | null): string => color ?? '#ffffff00';

  const fill = areaColor(text.fillColor, false, (fillColor, done) => onStyle({ fillColor }, done));
  add('fillColor', text.fillColorShort, fill.button, (style) => fill.set(style.fillColor));

  const line = areaColor(text.lineColor, true, (color, done) =>
    onStyle({ color: solid(color) }, done),
  );
  add('lineColor', text.lineColorShort, line.button, (style) => line.set(seen(style.color)));

  const marker = buildColorButton<string>({
    kit,
    label: text.markerColor,
    ring: true,
    value: '#ffffff',
    seeThrough: false,
    onChange: (highlightColor, done) => onStyle({ highlightColor }, done),
  });
  popovers.push(marker);
  add('markerColor', text.markerColorShort, marker.button, (style) =>
    marker.set(style.highlightColor),
  );

  let style: StylePalette | undefined;
  const outline = areaColor(text.lineColor, true, (color, done) => {
    const change = { outlineColor: solid(color) };
    // Choosing a colour means wanting the line, so give it a width if it has none.
    const needsWidth = color !== null && style?.outlineWidth === 0;
    onStyle(needsWidth ? { ...change, outlineWidth: SMALL * unit } : change, done);
  });
  add('outlineColor', text.lineColorShort, outline.button, ({ outlineColor, outlineWidth }) =>
    outline.set(outlineWidth === 0 ? null : seen(outlineColor)),
  );

  const lineWidth = sizes(text.lineWidth, LINE_WIDTHS, (width) =>
    onStyle({ strokeWidth: width * unit }, true),
  );
  add('lineWidth', text.lineWidthShort, lineWidth.control.button, ({ strokeWidth }) =>
    lineWidth.show(strokeWidth / unit),
  );

  const outlineWidth = sizes(
    text.lineWidth,
    [{ value: 0, name: 'noOutline' }, ...LINE_WIDTHS],
    (width) => onStyle({ outlineWidth: width * unit }, true),
  );
  add('outlineWidth', text.lineWidthShort, outlineWidth.control.button, (shown) =>
    outlineWidth.show(shown.outlineWidth / unit),
  );

  const radius = number(text.cornerRadius, 0.5, (cornerRadius, done) =>
    onStyle({ cornerRadius }, done),
  );
  add('cornerRadius', text.cornerRadiusShort, radius.button, (shown) =>
    radius.set(shown.cornerRadius),
  );

  const [start, end] = (['start', 'end'] as const).map((side) => {
    const picker = buildDropdown<ArrowEnd>({
      kit,
      label: side === 'start' ? text.lineStart : text.lineEnd,
      items: lineEnds(side, text),
      value: 'none',
      onChange: (value) =>
        onStyle(side === 'start' ? { arrowStart: value } : { arrowEnd: value }, true),
    });
    picker.button.dataset.side = side;
    popovers.push(picker);
    return picker;
  });
  if (start && end) {
    const pair = document.createElement('div');
    pair.className = 'iris-annotate-ends';
    pair.append(
      buildField(text.lineStartShort, start.button),
      buildField(text.lineEndShort, end.button),
    );
    pair.hidden = true;
    fields.set('ends', pair);
    controls.append(pair);
    updates.push(({ arrowStart, arrowEnd }) => {
      start.set(arrowStart);
      end.set(arrowEnd);
    });
  }

  const background = areaColor(text.fillColor, false, (textBackground, done) =>
    onStyle({ textBackground }, done),
  );
  add('textBackground', text.fillColorShort, background.button, (shown) =>
    background.set(shown.textBackground),
  );

  const textColor = areaColor(text.fontColor, false, (color, done) =>
    onStyle({ textColor: solid(color) }, done),
  );
  add('textColor', text.fontColorShort, textColor.button, (shown) =>
    textColor.set(seen(shown.textColor)),
  );

  const own = options.fonts?.map(({ label, family }) => ({ key: family, label }));
  const fonts = (own ?? TEXT_FONTS).map(({ key, label }) => ({
    key,
    label: label || text.systemFont,
  }));
  const font = buildDropdown({
    kit,
    label: text.font,
    className: 'iris-annotate-font',
    items: fonts.map(({ key, label }) => ({
      value: key,
      label,
      fontFamily: fontStackFor(key),
    })),
    value: fonts[0]?.key ?? '',
    onChange: (fontFamily) => onStyle({ fontFamily }, true),
  });
  popovers.push(font);
  add('font', text.fontShort, font.button, (shown) => font.set(shown.fontFamily));

  const fontStyle = buildDropdown({
    kit,
    label: text.fontStyle,
    className: 'iris-annotate-font-style',
    items: [
      { value: 'normal normal', label: text.normal },
      { value: 'bold normal', label: text.bold, bold: true },
      { value: 'normal italic', label: text.italic, italic: true },
      { value: 'bold italic', label: text.boldItalic, bold: true, italic: true },
    ],
    value: 'normal normal',
    onChange: (value) =>
      onStyle(
        {
          fontWeight: value.startsWith('bold') ? 'bold' : 'normal',
          fontStyle: value.endsWith('italic') ? 'italic' : 'normal',
        },
        true,
      ),
  });
  popovers.push(fontStyle);
  add('fontStyle', text.fontStyleShort, fontStyle.button, (shown) =>
    fontStyle.set(`${shown.fontWeight} ${shown.fontStyle}`),
  );

  const fontSize = sizes(text.fontSize, FONT_SIZES, (size) =>
    onStyle({ fontSize: Math.max(1, Math.round(size * fontPercent)) }, true),
  );
  add('fontSize', text.fontSizeShort, fontSize.control.button, (shown) =>
    fontSize.show(shown.fontSize / fontPercent),
  );

  const lineHeight = sizes(text.lineHeight, LINE_HEIGHTS, (value) =>
    onStyle({ lineHeight: value }, true),
  );
  add('lineHeight', text.lineHeightShort, lineHeight.control.button, (shown) =>
    lineHeight.show(shown.lineHeight),
  );

  const align = document.createElement('div');
  align.className = 'iris-segments';
  align.setAttribute('role', 'radiogroup');
  align.setAttribute('aria-label', text.alignment);
  const alignButtons = ALIGNS.map(({ id, name }) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('role', 'radio');
    button.setAttribute('aria-label', text[name]);
    button.title = text[name];
    button.dataset.align = id;
    button.innerHTML = kit.icon(name, { width: 14, height: 14 });
    button.addEventListener('click', () => onStyle({ textAlign: id }, true));
    align.append(button);
    return button;
  });
  add('align', text.alignmentShort, align, ({ textAlign }) => {
    for (const button of alignButtons) {
      button.setAttribute('aria-checked', String(button.dataset.align === textAlign));
    }
  });

  /** Several numbers and a colour that belong together, in one pill. */
  function pill(label: string, ...parts: HTMLElement[]): HTMLElement {
    const group = document.createElement('div');
    group.className = 'iris-number-group';
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', label);
    group.append(...parts);
    return group;
  }

  const setShadow = (change: Partial<StylePalette['textShadow']>, done: boolean): void => {
    if (style) onStyle({ textShadow: { ...style.textShadow, ...change } }, done);
  };
  const shadowX = number(text.shadowX, 0.5, (x, done) => setShadow({ x }, done), {
    min: -0.5,
    prefix: text.shadowXShort,
  });
  const shadowY = number(text.shadowY, 0.5, (y, done) => setShadow({ y }, done), {
    min: -0.5,
    prefix: text.shadowYShort,
  });
  const shadowBlur = number(text.shadowBlur, 0.5, (blur, done) => setShadow({ blur }, done), {
    prefix: text.shadowBlurShort,
  });
  const shadowColor = areaColor(text.shadowColor, false, (color, done) =>
    setShadow({ color: solid(color) }, done),
  );
  add(
    'shadow',
    text.shadowShort,
    pill(text.shadow, shadowX.button, shadowY.button, shadowBlur.button, shadowColor.button),
    ({ textShadow }) => {
      shadowX.set(textShadow.x);
      shadowY.set(textShadow.y);
      shadowBlur.set(textShadow.blur);
      shadowColor.set(seen(textShadow.color));
    },
  );

  const setOutline = (change: Partial<StylePalette['textOutline']>, done: boolean): void => {
    if (style) onStyle({ textOutline: { ...style.textOutline, ...change } }, done);
  };
  const edgeWidth = number(text.outlineWidth, 0.2, (width, done) => setOutline({ width }, done), {
    prefix: text.outlineWidthShort,
  });
  const edgeColor = areaColor(text.outlineColor, false, (color, done) =>
    setOutline({ color: solid(color) }, done),
  );
  add(
    'textOutline',
    text.outlineShort,
    pill(text.outline, edgeWidth.button, edgeColor.button),
    ({ textOutline }) => {
      edgeWidth.set(textOutline.width);
      edgeColor.set(seen(textOutline.color));
    },
  );

  // The keyboard's way to place a shape: a default one at the centre, then its exact position.
  const insertButton = keyboardOnly(document.createElement('button'));
  insertButton.type = 'button';
  insertButton.classList.add('iris-annotate-insert');
  setIconText(insertButton, kit.icon('plus'), text.insert);
  insertButton.setAttribute('aria-label', text.insertHint);
  // A key press reports no click count.
  insertButton.addEventListener('click', (event) => options.onInsertAtCenter(event.detail === 0));
  controls.append(insertButton);
  stackControls(kit, container, [controls], toolbar);

  function setActiveTool(tool: AnnotateTool): void {
    for (const [id, button] of toolButtons) {
      button.setAttribute('aria-pressed', String(id === tool));
    }
    insertButton.disabled = !isKeyboardPlaceableKind(tool);
    const active = toolButtons.get(tool);
    if (active) revealIn(toolbar, active);
  }
  setActiveTool(options.initialTool);

  let shown = '';
  return {
    container,
    toolButtons,
    insertButton,
    setActiveTool,
    show(next, nextStyle) {
      style = nextStyle;
      for (const [field, element] of fields) element.hidden = !next.includes(field);
      for (const update of updates) update(nextStyle);
      if (next.join() !== shown) controls.scrollLeft = 0;
      shown = next.join();
    },
    closePopovers() {
      for (const popover of popovers) popover.close();
    },
    revealActiveTool() {
      const active = toolbar.querySelector<HTMLElement>('[aria-pressed="true"]');
      if (active) revealIn(toolbar, active, 'auto');
    },
  };
}

const SMALL = LINE_WIDTHS[1]?.value ?? 10;

/** A colour with no strength shows as transparent. */
function seen(color: string): string | null {
  return /^#[0-9a-f]{6}00$/i.test(color) ? null : color;
}
