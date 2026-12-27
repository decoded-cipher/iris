/**
 * Build the annotation panel: one row of style controls, with the row
 * of tools under it.
 */

import {
  type AnnotateTool,
  type ArrowEnd,
  isKeyboardPlaceableKind,
  type StylePalette,
  TEXT_FONTS,
  type TextAlign,
} from 'inovus-iris-core';
import { buildField, trackFill } from '../../dom/field.js';
import { revealIn } from '../../dom/reveal.js';
import { icon } from '../../icons.js';
import { type ArrowEndsValue, buildArrowEnds } from './arrow-ends.js';
import { buildColorButton } from './color-button.js';

export interface AnnotatePanelOptions {
  readonly initialTool: AnnotateTool;
  readonly initialStyle: StylePalette;
  onSelectTool(tool: AnnotateTool): void;
  onColorChange(color: string): void;
  onStrokeWidthChange(width: number): void;
  /** The width slider is still being dragged. */
  onStrokeWidthPreview?(width: number): void;
  onFontFamilyChange(fontFamily: string): void;
  onFontSizeChange(fontSize: number): void;
  onToggleBold(): void;
  onToggleItalic(): void;
  onAlignChange(align: TextAlign): void;
  /** One of the arrow ends was picked. */
  onArrowEndChange(side: 'start' | 'end', value: ArrowEnd): void;
  /**
   * Insert the active drawing tool's default shape at image centre. The panel
   * offers it only for tools with a default shape (`isKeyboardPlaceableKind`).
   */
  onInsertAtCenter(viaKeyboard: boolean): void;
}

export interface AnnotatePanel {
  readonly container: HTMLDivElement;
  readonly toolButtons: ReadonlyMap<AnnotateTool, HTMLButtonElement>;
  readonly colorButton: HTMLButtonElement;
  readonly hexInput: HTMLInputElement;
  readonly colorSwatches: ReadonlyArray<HTMLButtonElement>;
  readonly strokeRange: HTMLInputElement;
  readonly fontSelect: HTMLSelectElement;
  readonly fontSizeInput: HTMLInputElement;
  readonly boldButton: HTMLButtonElement;
  readonly italicButton: HTMLButtonElement;
  readonly alignButtons: ReadonlyMap<TextAlign, HTMLButtonElement>;
  readonly insertButton: HTMLButtonElement;
  setActiveTool(tool: AnnotateTool): void;
  setStyle(style: StylePalette): void;
  /** Show a line of guidance in place of the controls; `null` brings them back. */
  setHint(text: string | null): void;
  /** Show the Start/End pickers with these values, or hide them. */
  setArrowEnds(ends: ArrowEndsValue | null): void;
  /**
   * Show the per-mode controls for the active tool / selection. `text` reveals
   * the font/size/bold/italic/align row; `emoji` hides the colour + stroke
   * controls (an emoji carries its own colour). Stroke width hides for both.
   */
  setControlsMode(mode: { readonly text: boolean; readonly emoji: boolean }): void;
  closePopovers(): void;
  /** Scroll the active tool into the strip. Call once the panel is on the page. */
  revealActiveTool(): void;
}

/**
 * Tool icons. Sourced from Lucide via the shared icons module so the
 * whole editor reads as one icon family (history controls, lock
 * toggle, annotation tools). The select cursor is filled to match
 * the conventional pointer-arrow visual; the others are stroked
 * outlines.
 */
const TOOL_DEFS: ReadonlyArray<{ id: AnnotateTool; label: string; icon: string }> = [
  {
    id: 'select',
    label: 'Select',
    icon: icon('select', { fill: 'currentColor', 'stroke-width': 1 }),
  },
  { id: 'freehand', label: 'Freehand', icon: icon('freehand') },
  { id: 'highlight', label: 'Highlight', icon: icon('highlight') },
  { id: 'eraser', label: 'Eraser', icon: icon('eraser') },
  { id: 'path', label: 'Path', icon: icon('path') },
  { id: 'line', label: 'Line', icon: icon('line') },
  { id: 'arrow', label: 'Arrow', icon: icon('arrow') },
  { id: 'rect', label: 'Rectangle', icon: icon('rect') },
  { id: 'ellipse', label: 'Ellipse', icon: icon('ellipse') },
  { id: 'text', label: 'Text', icon: icon('text') },
];

/** Font-size bounds in image-space px; the single source for the input's
 *  min/max attributes and the typed-value validation (kept from drifting). */
const FONT_SIZE_MIN = 8;
const FONT_SIZE_MAX = 400;

export function buildAnnotatePanel(options: AnnotatePanelOptions): AnnotatePanel {
  const container = document.createElement('div');
  container.className = 'iris-annotate-panel';
  container.setAttribute('role', 'group');
  container.setAttribute('aria-label', 'Annotate');

  // ----- Tool toolbar -----
  const toolbar = document.createElement('div');
  toolbar.className = 'iris-annotate-toolbar';
  toolbar.setAttribute('role', 'toolbar');
  toolbar.setAttribute('aria-label', 'Annotation tools');

  const toolButtons = new Map<AnnotateTool, HTMLButtonElement>();
  for (const def of TOOL_DEFS) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'iris-annotate-tool';
    button.dataset.tool = def.id;
    button.setAttribute('aria-label', def.label);
    button.title = def.label;
    button.setAttribute('aria-pressed', def.id === options.initialTool ? 'true' : 'false');
    button.innerHTML = `${def.icon}<span>${def.label}</span>`;
    button.addEventListener('click', () => options.onSelectTool(def.id));
    toolbar.appendChild(button);
    toolButtons.set(def.id, button);
  }

  // ----- Style controls (color + stroke) -----
  const styleRow = document.createElement('div');
  styleRow.className = 'iris-annotate-style-row';

  const color = buildColorButton(options.initialStyle.color, options.onColorChange);
  const colorField = buildField('Colour', color.button);

  const strokeRange = document.createElement('input');
  strokeRange.type = 'range';
  strokeRange.className = 'iris-annotate-stroke';
  strokeRange.min = '1';
  strokeRange.max = '40';
  strokeRange.step = '1';
  strokeRange.value = String(options.initialStyle.strokeWidth);
  strokeRange.setAttribute('aria-label', 'Stroke width');
  strokeRange.addEventListener('input', () =>
    options.onStrokeWidthPreview?.(strokeRange.valueAsNumber),
  );
  strokeRange.addEventListener('change', () =>
    options.onStrokeWidthChange(strokeRange.valueAsNumber),
  );
  const syncStrokeFill = trackFill(strokeRange);
  const strokeField = buildField('Width', strokeRange);

  // The keyboard's way to place a shape: a default one at the centre, then its
  // exact position. Hidden for tools that have no default shape.
  const insertButton = document.createElement('button');
  insertButton.type = 'button';
  insertButton.className = 'iris-annotate-insert';
  insertButton.innerHTML = `${icon('plus')}<span>Insert</span>`;
  insertButton.setAttribute('aria-label', 'Insert annotation at image centre');
  insertButton.title = 'Insert at centre';
  insertButton.disabled = !canInsertForTool(options.initialTool);
  // A key press reports no click count.
  insertButton.addEventListener('click', (event) => options.onInsertAtCenter(event.detail === 0));

  const arrowEnds = buildArrowEnds(options.onArrowEndChange);
  styleRow.append(colorField, strokeField, arrowEnds.container);

  // ----- Text controls (font family / size / bold / italic / align) -----
  const textRow = document.createElement('div');
  textRow.className = 'iris-annotate-text-row';
  textRow.style.display = 'none';

  const fontSelect = document.createElement('select');
  fontSelect.className = 'iris-annotate-font';
  fontSelect.setAttribute('aria-label', 'Font');
  for (const font of TEXT_FONTS) {
    const option = document.createElement('option');
    option.value = font.key;
    option.textContent = font.label;
    fontSelect.appendChild(option);
  }
  fontSelect.value = options.initialStyle.fontFamily;
  fontSelect.addEventListener('change', () => options.onFontFamilyChange(fontSelect.value));

  // Last accepted font size, used to revert invalid typed input. Kept in sync
  // by `setStyle` so a typo restores the *current* size, not the palette default.
  let lastValidFontSize = options.initialStyle.fontSize;
  const fontSizeInput = document.createElement('input');
  fontSizeInput.type = 'number';
  fontSizeInput.className = 'iris-annotate-font-size';
  fontSizeInput.min = String(FONT_SIZE_MIN);
  fontSizeInput.max = String(FONT_SIZE_MAX);
  fontSizeInput.step = '1';
  fontSizeInput.value = String(options.initialStyle.fontSize);
  fontSizeInput.setAttribute('aria-label', 'Font size');
  fontSizeInput.addEventListener('change', () => {
    const value = Math.round(fontSizeInput.valueAsNumber);
    // Enforce both bounds (the min/max attributes only constrain the spinner
    // arrows, not typed input); revert out-of-range entries to the last valid.
    if (Number.isFinite(value) && value >= FONT_SIZE_MIN && value <= FONT_SIZE_MAX) {
      lastValidFontSize = value;
      options.onFontSizeChange(value);
    } else {
      fontSizeInput.value = String(lastValidFontSize);
    }
  });

  const boldButton = document.createElement('button');
  boldButton.type = 'button';
  boldButton.className = 'iris-annotate-text-toggle';
  boldButton.innerHTML = icon('bold');
  boldButton.setAttribute('aria-label', 'Bold');
  boldButton.title = 'Bold';
  boldButton.setAttribute(
    'aria-pressed',
    options.initialStyle.fontWeight === 'bold' ? 'true' : 'false',
  );
  boldButton.addEventListener('click', () => options.onToggleBold());

  const italicButton = document.createElement('button');
  italicButton.type = 'button';
  italicButton.className = 'iris-annotate-text-toggle';
  italicButton.innerHTML = icon('italic');
  italicButton.setAttribute('aria-label', 'Italic');
  italicButton.title = 'Italic';
  italicButton.setAttribute(
    'aria-pressed',
    options.initialStyle.fontStyle === 'italic' ? 'true' : 'false',
  );
  italicButton.addEventListener('click', () => options.onToggleItalic());

  const alignGroup = document.createElement('div');
  alignGroup.className = 'iris-annotate-align';
  alignGroup.setAttribute('role', 'radiogroup');
  alignGroup.setAttribute('aria-label', 'Text alignment');
  const alignButtons = new Map<TextAlign, HTMLButtonElement>();
  const ALIGN_DEFS: ReadonlyArray<{ id: TextAlign; label: string; icon: string }> = [
    { id: 'left', label: 'Align left', icon: icon('alignLeft') },
    { id: 'center', label: 'Align centre', icon: icon('alignCenter') },
    { id: 'right', label: 'Align right', icon: icon('alignRight') },
  ];
  for (const def of ALIGN_DEFS) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'iris-annotate-align-button';
    button.setAttribute('role', 'radio');
    button.setAttribute('aria-label', def.label);
    button.title = def.label;
    button.innerHTML = def.icon;
    button.setAttribute(
      'aria-checked',
      def.id === options.initialStyle.textAlign ? 'true' : 'false',
    );
    button.addEventListener('click', () => options.onAlignChange(def.id));
    alignGroup.appendChild(button);
    alignButtons.set(def.id, button);
  }

  const styleGroup = document.createElement('div');
  styleGroup.className = 'iris-annotate-text-styles';
  styleGroup.append(boldButton, italicButton, alignGroup);
  textRow.append(
    buildField('Font', fontSelect),
    buildField('Size', fontSizeInput),
    buildField('Style', styleGroup),
  );

  const hint = document.createElement('p');
  hint.className = 'iris-panel-hint';
  hint.hidden = true;

  const controls = document.createElement('div');
  controls.className = 'iris-panel-controls';
  controls.append(hint, styleRow, textRow, insertButton);
  container.append(controls, toolbar);

  function setActiveTool(tool: AnnotateTool): void {
    for (const [id, button] of toolButtons) {
      button.setAttribute('aria-pressed', id === tool ? 'true' : 'false');
    }
    insertButton.disabled = !canInsertForTool(tool);
    const active = toolButtons.get(tool);
    if (active) revealIn(toolbar, active);
  }

  function setStyle(style: StylePalette): void {
    color.set(style.color);
    if (strokeRange.valueAsNumber !== style.strokeWidth) {
      strokeRange.value = String(style.strokeWidth);
    }
    syncStrokeFill();
    // Text controls reflect the same palette (current style for new shapes, or
    // the selected text shape's attributes, both threaded through here).
    if (fontSelect.value !== style.fontFamily) fontSelect.value = style.fontFamily;
    lastValidFontSize = style.fontSize;
    if (Math.round(fontSizeInput.valueAsNumber) !== style.fontSize) {
      fontSizeInput.value = String(style.fontSize);
    }
    boldButton.setAttribute('aria-pressed', style.fontWeight === 'bold' ? 'true' : 'false');
    italicButton.setAttribute('aria-pressed', style.fontStyle === 'italic' ? 'true' : 'false');
    for (const [id, button] of alignButtons) {
      button.setAttribute('aria-checked', id === style.textAlign ? 'true' : 'false');
    }
  }

  function setHint(text: string | null): void {
    hint.hidden = text === null;
    hint.textContent = text ?? '';
    styleRow.hidden = text !== null;
  }

  function setControlsMode(mode: { readonly text: boolean; readonly emoji: boolean }): void {
    textRow.style.display = mode.text ? '' : 'none';
    // An emoji or sticker carries its own colour.
    colorField.style.display = mode.emoji ? 'none' : '';
    if (mode.emoji) color.close();
    // Stroke width is meaningless for both text (font-size drives it) and emoji;
    // swap it out so the relevant row owns sizing.
    strokeField.style.display = mode.text || mode.emoji ? 'none' : '';
  }

  setActiveTool(options.initialTool);
  setStyle(options.initialStyle);

  return {
    container,
    toolButtons,
    colorButton: color.button,
    hexInput: color.hexInput,
    colorSwatches: color.swatches,
    strokeRange,
    fontSelect,
    fontSizeInput,
    boldButton,
    italicButton,
    alignButtons,
    insertButton,
    setActiveTool,
    setStyle,
    setHint,
    setArrowEnds: arrowEnds.set,
    setControlsMode,
    closePopovers: color.close,
    revealActiveTool() {
      const active = toolbar.querySelector<HTMLElement>('[aria-pressed="true"]');
      if (active) revealIn(toolbar, active, 'auto');
    },
  };
}

/**
 * Whether the active tool exposes a default-at-centre keyboard
 * placement path. The toolbar's `select` button isn't a drawing
 * tool, and `freehand` / `highlight` are gestural — neither has a
 * meaningful "default shape" to place., Phase 6.3.
 */
function canInsertForTool(tool: AnnotateTool): boolean {
  if (tool === 'select') return false;
  return isKeyboardPlaceableKind(tool);
}
