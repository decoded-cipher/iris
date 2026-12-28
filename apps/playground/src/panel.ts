/** The switches beside the editor. Each of them is an option any page can set. */

import type { EditorPart } from 'iris-editor';
import { buildChoice } from './choice.js';
import { photoUrl, SAMPLES, type Sample, TOOLS, thumbUrl } from './content.js';
import { ACCENTS, FORMATS, type Look } from './look.js';

const LAYOUT = { topBar: 'Top bar', toolList: 'Tool list' };
const CROP = {
  cropShape: 'Crop shape',
  cropHandles: 'Corner handles',
  rotation: 'Rotation',
  scale: 'Scale',
  flipVertical: 'Flip vertical',
};

export interface Panel {
  show(look: Look, photo: string | File): void;
}

export function buildPanel(
  host: HTMLElement,
  on: {
    change(look: Partial<Look>): void;
    sample(sample: Sample): void;
    own(): void;
  },
): Panel {
  function group(title: string, className: string): HTMLFieldSetElement {
    const fieldset = document.createElement('fieldset');
    fieldset.className = className;
    const legend = document.createElement('legend');
    legend.textContent = title;
    fieldset.append(legend);
    host.append(fieldset);
    return fieldset;
  }

  function button(parent: HTMLElement, value: string, label: string): HTMLButtonElement {
    const made = document.createElement('button');
    made.type = 'button';
    made.value = value;
    made.setAttribute('aria-label', label);
    parent.append(made);
    return made;
  }

  function tick(parent: HTMLElement, value: string, name: string): HTMLInputElement {
    const label = document.createElement('label');
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.value = value;
    label.append(box, name);
    parent.append(label);
    return box;
  }

  const image = group('Image', 'live-photos');
  const photos = SAMPLES.map((sample) => {
    const made = button(image, photoUrl(sample), sample.label);
    const thumb = new Image();
    thumb.loading = 'lazy';
    thumb.src = thumbUrl(sample);
    thumb.alt = '';
    made.append(thumb);
    made.addEventListener('click', () => on.sample(sample));
    return made;
  });
  const own = button(image, '', 'Use your own photo');
  own.className = 'live-own';
  own.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>';
  own.addEventListener('click', on.own);

  const toolGroup = group('Tools', 'live-ticks live-tools');
  const tools = TOOLS.map(({ id, name }) => tick(toolGroup, id, name));
  toolGroup.addEventListener('change', () => {
    on.change({ tools: tools.filter((box) => box.checked).map((box) => box.value) });
  });

  const layoutGroup = group('Layout', 'live-ticks');
  const cropGroup = group('Crop', 'live-ticks');
  const partsOf = (parent: HTMLElement, names: Partial<Record<EditorPart, string>>) =>
    Object.entries(names).map(([part, name]) => tick(parent, part, name));
  const parts = [...partsOf(layoutGroup, LAYOUT), ...partsOf(cropGroup, CROP)];
  for (const box of parts) {
    box.addEventListener('change', () => {
      const hidden = parts.filter(({ checked }) => !checked);
      on.change({ hide: hidden.map(({ value }) => value as EditorPart) });
    });
  }

  const lookGroup = group('Look', 'live-ticks');
  const corners = buildChoice(
    'Corners',
    { round: 'Round corners', square: 'Square corners' },
    (value) => on.change({ corners: value as Look['corners'] }),
  );
  lookGroup.append(corners.button);
  const row = document.createElement('div');
  row.className = 'live-accents';
  lookGroup.append(row);
  const accents = ACCENTS.map(({ name, color }) => {
    const made = button(row, color, name);
    made.style.setProperty('--swatch', color);
    made.addEventListener('click', () => on.change({ accent: color }));
    return made;
  });

  const saving = group('Saving', 'live-ticks');
  const format = buildChoice('Format', FORMATS, (value) =>
    on.change({ format: value as Look['format'] }),
  );
  saving.append(format.button);
  const strip = tick(saving, 'strip', 'Remove camera details');
  strip.addEventListener('change', () => on.change({ strip: strip.checked }));

  return {
    show(look, photo) {
      for (const made of photos) made.setAttribute('aria-pressed', String(made.value === photo));
      for (const made of accents) {
        made.setAttribute('aria-pressed', String(made.value === look.accent));
      }
      for (const box of tools) {
        box.checked = look.tools.includes(box.value);
        // The editor always needs one.
        box.disabled = box.checked && look.tools.length === 1;
      }
      for (const box of parts) box.checked = !look.hide.includes(box.value as EditorPart);
      cropGroup.disabled = !look.tools.includes('crop');
      corners.set(look.corners);
      format.set(look.format);
      strip.checked = look.strip;
    },
  };
}
