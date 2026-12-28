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
import { keyboardOnly } from '../../dom/keyboard-only.js';
import { buildNumberButton, type NumberButton } from '../../dom/number-button.js';
import { revealIn } from '../../dom/reveal.js';
import { type IconName, icon } from '../../icons.js';
import {
  FONT_SIZES,
  LINE_HEIGHTS,
  LINE_WIDTHS,
  type NamedSize,
  nearestSize,
  type StyleField,
} from './style-fields.js';

export interface AnnotatePanelOptions {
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
  readonly label: string;
  /** What to do with it, for tools that have no controls to say so. */
  readonly description?: string;
}> = [
  { id: 'freehand', label: 'Sharpie' },
  { id: 'eraser', label: 'Eraser', description: 'Drag over a drawing to erase it' },
  { id: 'text', label: 'Text' },
  { id: 'path', label: 'Path' },
  { id: 'line', label: 'Line' },
  { id: 'arrow', label: 'Arrow' },
  { id: 'rect', label: 'Rectangle' },
  { id: 'ellipse', label: 'Ellipse' },
  { id: 'highlight', label: 'Highlight' },
  { id: 'select', label: 'Select', description: 'Select a drawing to edit it' },
];

const ENDS: ReadonlyArray<{ readonly value: ArrowEnd; readonly label: string }> = [
  { value: 'none', label: 'None' },
  { value: 'bar', label: 'Bar' },
  { value: 'arrow-outline', label: 'Arrow' },
  { value: 'arrow', label: 'Arrow solid' },
  { value: 'circle', label: 'Circle solid' },
  { value: 'square', label: 'Square solid' },
];

const ALIGNS: ReadonlyArray<{ id: TextAlign; label: string; icon: IconName }> = [
  { id: 'left', label: 'Align left', icon: 'alignLeft' },
  { id: 'center', label: 'Align center', icon: 'alignCenter' },
  { id: 'right', label: 'Align right', icon: 'alignRight' },
];

const percent = (value: number): string => `${Math.round(value * 100)}%`;

export function buildAnnotatePanel(options: AnnotatePanelOptions): AnnotatePanel {
  const { unit, fontPercent, onStyle } = options;
  const container = document.createElement('div');
  container.className = 'iris-annotate-panel';
  container.setAttribute('role', 'group');
  container.setAttribute('aria-label', 'Annotate');

  const toolbar = document.createElement('div');
  toolbar.className = 'iris-annotate-toolbar iris-strip';
  toolbar.setAttribute('role', 'toolbar');
  toolbar.setAttribute('aria-label', 'Annotation tools');
  const toolButtons = new Map<AnnotateTool, HTMLButtonElement>();
  for (const { id, label, description } of TOOLS) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'iris-annotate-tool';
    button.dataset.tool = id;
    button.setAttribute('aria-label', label);
    if (description) button.setAttribute('aria-description', description);
    button.title = description ?? label;
    button.innerHTML = `${icon(id, { width: 14, height: 14 })}<span>${label}</span>`;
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
      label,
      items: items.map((item) => ({ value: String(item.value), label: item.label })),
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

  const fill = areaColor('Fill color', false, (fillColor, done) => onStyle({ fillColor }, done));
  add('fillColor', 'fill color', fill.button, (style) => fill.set(style.fillColor));

  const line = areaColor('Line color', true, (color, done) =>
    onStyle({ color: solid(color) }, done),
  );
  add('lineColor', 'line color', line.button, (style) => line.set(seen(style.color)));

  const marker = buildColorButton<string>({
    label: 'Marker color',
    ring: true,
    value: '#ffffff',
    seeThrough: false,
    onChange: (highlightColor, done) => onStyle({ highlightColor }, done),
  });
  popovers.push(marker);
  add('markerColor', 'line color', marker.button, (style) => marker.set(style.highlightColor));

  let style: StylePalette | undefined;
  const outline = areaColor('Line color', true, (color, done) => {
    const change = { outlineColor: solid(color) };
    // Choosing a colour means wanting the line, so give it a width if it has none.
    const needsWidth = color !== null && style?.outlineWidth === 0;
    onStyle(needsWidth ? { ...change, outlineWidth: SMALL * unit } : change, done);
  });
  add('outlineColor', 'line color', outline.button, ({ outlineColor, outlineWidth }) =>
    outline.set(outlineWidth === 0 ? null : seen(outlineColor)),
  );

  const lineWidth = sizes('Line width', LINE_WIDTHS, (width) =>
    onStyle({ strokeWidth: width * unit }, true),
  );
  add('lineWidth', 'line width', lineWidth.control.button, ({ strokeWidth }) =>
    lineWidth.show(strokeWidth / unit),
  );

  const outlineWidth = sizes(
    'Line width',
    [{ value: 0, label: 'No outline' }, ...LINE_WIDTHS],
    (width) => onStyle({ outlineWidth: width * unit }, true),
  );
  add('outlineWidth', 'line width', outlineWidth.control.button, (shown) =>
    outlineWidth.show(shown.outlineWidth / unit),
  );

  const radius = number('Corner radius', 0.5, (cornerRadius, done) =>
    onStyle({ cornerRadius }, done),
  );
  add('cornerRadius', 'corner radius', radius.button, (shown) => radius.set(shown.cornerRadius));

  const [start, end] = (['start', 'end'] as const).map((side) => {
    const picker = buildDropdown<ArrowEnd>({
      label: `Line ${side}`,
      items: ENDS,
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
    pair.append(buildField('start', start.button), buildField('end', end.button));
    pair.hidden = true;
    fields.set('ends', pair);
    controls.append(pair);
    updates.push(({ arrowStart, arrowEnd }) => {
      start.set(arrowStart);
      end.set(arrowEnd);
    });
  }

  const background = areaColor('Fill color', false, (textBackground, done) =>
    onStyle({ textBackground }, done),
  );
  add('textBackground', 'fill color', background.button, (shown) =>
    background.set(shown.textBackground),
  );

  const textColor = areaColor('Font color', false, (color, done) =>
    onStyle({ textColor: solid(color) }, done),
  );
  add('textColor', 'font color', textColor.button, (shown) => textColor.set(seen(shown.textColor)));

  const fonts = options.fonts?.map(({ label, family }) => ({ key: family, label })) ?? TEXT_FONTS;
  const font = buildDropdown({
    label: 'Font',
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
  add('font', 'font', font.button, (shown) => font.set(shown.fontFamily));

  const fontStyle = buildDropdown({
    label: 'Font style',
    className: 'iris-annotate-font-style',
    items: [
      { value: 'normal normal', label: 'Normal' },
      { value: 'bold normal', label: 'Bold', bold: true },
      { value: 'normal italic', label: 'Italic', italic: true },
      { value: 'bold italic', label: 'Bold Italic', bold: true, italic: true },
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
  add('fontStyle', 'font style', fontStyle.button, (shown) =>
    fontStyle.set(`${shown.fontWeight} ${shown.fontStyle}`),
  );

  const fontSize = sizes('Font size', FONT_SIZES, (size) =>
    onStyle({ fontSize: Math.max(1, Math.round(size * fontPercent)) }, true),
  );
  add('fontSize', 'font size', fontSize.control.button, (shown) =>
    fontSize.show(shown.fontSize / fontPercent),
  );

  const lineHeight = sizes('Line height', LINE_HEIGHTS, (value) =>
    onStyle({ lineHeight: value }, true),
  );
  add('lineHeight', 'line height', lineHeight.control.button, (shown) =>
    lineHeight.show(shown.lineHeight),
  );

  const align = document.createElement('div');
  align.className = 'iris-segments';
  align.setAttribute('role', 'radiogroup');
  align.setAttribute('aria-label', 'Text alignment');
  const alignButtons = ALIGNS.map(({ id, label, icon: name }) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('role', 'radio');
    button.setAttribute('aria-label', label);
    button.title = label;
    button.dataset.align = id;
    button.innerHTML = icon(name, { width: 14, height: 14 });
    button.addEventListener('click', () => onStyle({ textAlign: id }, true));
    align.append(button);
    return button;
  });
  add('align', 'text align', align, ({ textAlign }) => {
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
  const shadowX = number('Shadow, across', 0.5, (x, done) => setShadow({ x }, done), {
    min: -0.5,
    prefix: 'X',
  });
  const shadowY = number('Shadow, down', 0.5, (y, done) => setShadow({ y }, done), {
    min: -0.5,
    prefix: 'Y',
  });
  const shadowBlur = number('Shadow blur', 0.5, (blur, done) => setShadow({ blur }, done), {
    prefix: 'Blur',
  });
  const shadowColor = areaColor('Shadow color', false, (color, done) =>
    setShadow({ color: solid(color) }, done),
  );
  add(
    'shadow',
    'text shadow',
    pill('Text shadow', shadowX.button, shadowY.button, shadowBlur.button, shadowColor.button),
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
  const edgeWidth = number(
    'Text outline width',
    0.2,
    (width, done) => setOutline({ width }, done),
    {
      prefix: 'Width',
    },
  );
  const edgeColor = areaColor('Text outline color', false, (color, done) =>
    setOutline({ color: solid(color) }, done),
  );
  add(
    'textOutline',
    'text outline',
    pill('Text outline', edgeWidth.button, edgeColor.button),
    ({ textOutline }) => {
      edgeWidth.set(textOutline.width);
      edgeColor.set(seen(textOutline.color));
    },
  );

  // The keyboard's way to place a shape: a default one at the centre, then its exact position.
  const insertButton = keyboardOnly(document.createElement('button'));
  insertButton.type = 'button';
  insertButton.classList.add('iris-annotate-insert');
  insertButton.innerHTML = `${icon('plus')}<span>Insert</span>`;
  insertButton.setAttribute('aria-label', 'Insert annotation at image centre');
  // A key press reports no click count.
  insertButton.addEventListener('click', (event) => options.onInsertAtCenter(event.detail === 0));
  controls.append(insertButton);
  container.append(controls, toolbar);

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
