/** A colour dot, and the picker it opens. */

import { fillIn, type Kit } from '../kit.js';
import { expandHex, type Hsv, hexOf, hsvOf, opacityOf, parseHex, withOpacity } from './hex.js';
import { clientToElement, layoutSize } from './layout-box.js';
import { type NestedModalHandle, openNestedModal } from './nested-modal.js';
import { attachPointerDrag } from './pointer-drag.js';
import { buildSlider } from './slider.js';
import { COLOR_NAMES, CONTROL_TEXT } from './text.js';

export interface PaletteColor {
  /** `null` is transparent. */
  readonly value: string | null;
  /** Its word in `COLOR_NAMES`. */
  readonly name: keyof typeof COLOR_NAMES.english;
}

export const PALETTE: ReadonlyArray<PaletteColor> = [
  { value: null, name: 'transparent' },
  { value: '#ffffff', name: 'white' },
  { value: '#dddddd', name: 'silver' },
  { value: '#aaaaaa', name: 'grey' },
  { value: '#000000', name: 'black' },
  { value: '#001f3f', name: 'navy' },
  { value: '#0074d9', name: 'blue' },
  { value: '#7fdbff', name: 'aqua' },
  { value: '#39cccc', name: 'teal' },
  { value: '#3d9970', name: 'olive' },
  { value: '#2ecc40', name: 'green' },
  { value: '#ffdc00', name: 'yellow' },
  { value: '#ff851b', name: 'orange' },
  { value: '#ff4136', name: 'red' },
  { value: '#85144b', name: 'maroon' },
  { value: '#f012be', name: 'fuchsia' },
  { value: '#b10dc9', name: 'purple' },
];

export interface ColorButtonOptions<T extends string | null> {
  readonly kit: Kit;
  readonly label: string;
  readonly value: T;
  /** Draw the dot as a ring: the colour of a line, not of an area. */
  readonly ring?: boolean;
  /** Offer opacity and "Transparent". Leave off where the colour has to cover what is under it. */
  readonly seeThrough: null extends T ? true : false;
  /** `done` is false while a slider is still being dragged. */
  onChange(color: T, done: boolean): void;
}

export interface ColorButton<T extends string | null> {
  readonly button: HTMLButtonElement;
  readonly hexInput: HTMLInputElement;
  readonly swatches: ReadonlyArray<HTMLButtonElement>;
  set(color: T): void;
  close(): void;
}

const KEY_STEP = 0.02;

export function buildColorButton<T extends string | null>(
  options: ColorButtonOptions<T>,
): ColorButton<T> {
  const { kit, label, seeThrough } = options;
  const text = kit.text(CONTROL_TEXT);
  const names = kit.text(COLOR_NAMES);
  let hsv: Hsv = { h: 0, s: 0, v: 1 };
  let opacity = 1;
  let current: string | null = null;
  let popover: NestedModalHandle | undefined;

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'iris-color-button';
  if (options.ring) button.dataset.ring = '';
  button.setAttribute('aria-haspopup', 'dialog');

  const body = document.createElement('div');
  body.className = 'iris-color-popover-body';

  const area = document.createElement('div');
  area.className = 'iris-color-area';
  area.tabIndex = 0;
  area.setAttribute('role', 'slider');
  area.setAttribute('aria-label', text.shade);
  area.setAttribute('aria-valuemin', '0');
  area.setAttribute('aria-valuemax', '100');
  const thumb = document.createElement('span');
  thumb.className = 'iris-color-area-thumb';
  area.append(thumb);
  const pickAt = (point: { clientX: number; clientY: number }): void => {
    const { width, height } = layoutSize(area);
    const { x, y } = clientToElement(area, point.clientX, point.clientY);
    const share = (at: number, size: number): number => Math.max(0, Math.min(1, at / (size || 1)));
    mix({ ...hsv, s: share(x, width), v: 1 - share(y, height) }, false);
  };
  attachPointerDrag(area, (event) => {
    const before = { hsv, opacity };
    pickAt(event);
    return {
      onMove: pickAt,
      onCommit: () => report(true),
      onCancel() {
        opacity = before.opacity;
        mix(before.hsv, true);
      },
    };
  });
  area.addEventListener('keydown', (event) => {
    const step = event.shiftKey ? KEY_STEP * 5 : KEY_STEP;
    const by: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, step],
      ArrowDown: [0, -step],
    };
    const move = by[event.key];
    if (!move) return;
    event.preventDefault();
    const clamp = (value: number): number => Math.max(0, Math.min(1, value));
    mix({ ...hsv, s: clamp(hsv.s + move[0]), v: clamp(hsv.v + move[1]) }, true);
  });

  const hue = buildSlider({
    kit,
    label: text.hue,
    className: 'iris-color-hue',
    min: 0,
    max: 360,
    step: 1,
    value: 0,
    onChange: (h, done) => mix({ ...hsv, h }, done),
  });
  const alpha = buildSlider({
    kit,
    label: text.opacity,
    className: 'iris-color-opacity',
    min: 0,
    max: 100,
    step: 1,
    value: 100,
    format: (value) => `${value}%`,
    onChange(value, done) {
      opacity = value / 100;
      refresh();
      report(done);
    },
  });
  alpha.container.hidden = !seeThrough;

  const heading = document.createElement('div');
  heading.className = 'iris-color-heading';
  const title = document.createElement('span');
  title.textContent = text.palette;
  const hexInput = document.createElement('input');
  hexInput.type = 'text';
  hexInput.className = 'iris-color-hex';
  hexInput.maxLength = 9;
  hexInput.spellcheck = false;
  hexInput.autocomplete = 'off';
  hexInput.setAttribute('aria-label', text.colorCode);
  hexInput.placeholder = '#000000';
  hexInput.addEventListener('change', () => {
    const typed = parseHex(hexInput.value.trim());
    if (typed) choose(seeThrough ? typed : expandHex(typed));
    else refresh();
  });
  heading.append(title, hexInput);

  const grid = document.createElement('div');
  grid.className = 'iris-color-swatches';
  grid.setAttribute('role', 'radiogroup');
  grid.setAttribute('aria-label', text.palette);
  const swatches = PALETTE.filter(({ value }) => seeThrough || value !== null).map(
    ({ value, name }) => {
      const swatch = document.createElement('button');
      swatch.type = 'button';
      swatch.className = 'iris-color-swatch';
      swatch.setAttribute('role', 'radio');
      swatch.setAttribute('aria-label', names[name]);
      swatch.title = names[name];
      swatch.dataset.color = value ?? 'none';
      swatch.style.setProperty('--iris-swatch', value ?? 'transparent');
      swatch.addEventListener('click', () => choose(value));
      grid.appendChild(swatch);
      return swatch;
    },
  );
  body.append(area, hue.container, alpha.container, heading, grid);

  button.addEventListener('click', () => {
    popover = openNestedModal({
      kit,
      host: button.closest<HTMLElement>('.iris-editor') ?? document.body,
      anchor: button,
      placement: 'above',
      title: label,
      body,
      variant: 'iris-color-popover',
      showCloseButton: false,
      onClose: () => {
        popover = undefined;
      },
    });
  });

  function report(done: boolean): void {
    // `seeThrough` is false for every T without null, and then nothing sets one.
    options.onChange(current as T, done);
  }

  function mix(next: Hsv, done: boolean): void {
    hsv = next;
    // Picking a colour while it is transparent means wanting to see it.
    if (opacity === 0) opacity = 1;
    refresh();
    report(done);
  }

  function choose(color: string | null): void {
    read(color);
    report(true);
  }

  function read(color: string | null): void {
    opacity = opacityOf(color);
    if (color !== null) {
      const next = hsvOf(color);
      // Greys have no hue and black no strength: leave the sliders where they were.
      hsv = { h: next.s ? next.h : hsv.h, s: next.v ? next.s : hsv.s, v: next.v };
    }
    refresh();
  }

  function refresh(): void {
    const solid = hexOf(hsv);
    current = withOpacity(solid, seeThrough ? opacity : 1);
    const shown = current ?? 'transparent';
    button.style.setProperty('--iris-swatch', shown);
    button.dataset.color = current ?? 'none';
    const name = nameOf(current, names);
    button.setAttribute('aria-label', fillIn(text.nameAndValue, { name: label, value: name }));
    button.title = label;
    area.style.setProperty('--iris-hue', hexOf({ h: hsv.h, s: 1, v: 1 }));
    area.setAttribute('aria-valuenow', String(Math.round(hsv.v * 100)));
    area.setAttribute('aria-valuetext', name);
    thumb.style.left = `${hsv.s * 100}%`;
    thumb.style.top = `${(1 - hsv.v) * 100}%`;
    thumb.style.background = solid;
    alpha.container.style.setProperty('--iris-swatch', solid);
    hue.set(Math.round(hsv.h));
    alpha.set(Math.round(opacity * 100));
    if (document.activeElement !== hexInput) hexInput.value = current ?? '';
    for (const swatch of swatches) {
      swatch.setAttribute('aria-checked', String(swatch.dataset.color === (current ?? 'none')));
    }
  }

  read(options.value);
  return {
    button,
    hexInput,
    swatches,
    set(color) {
      // While a slider is dragged the same colour comes back; reading it would lose the hue.
      if (color !== current) read(color);
    },
    close: () => popover?.close(),
  };
}

function nameOf(color: string | null, names: typeof COLOR_NAMES.english): string {
  const known = PALETTE.find(({ value }) => value === color);
  return known ? names[known.name] : (color ?? names.transparent);
}
