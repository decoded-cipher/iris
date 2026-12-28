/** The switches beside the editor. Each of them is an option any page can set. */

import type { EditorPart } from 'iris-editor';
import { buildChoice } from './choice.js';
import { photoUrl, SAMPLES, type Sample, TOOLS, thumbUrl } from './content.js';
import { ACCENTS, FORMATS, type Look, type Switches } from './look.js';
import { SWITCH_GROUPS, type Switch } from './switches.js';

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

  /** As they are now: each switch changes one of them. */
  let switches: Switches;
  function addSwitch(
    parent: HTMLElement,
    [group, key, words, values]: Switch,
  ): (now: Look) => void {
    const change = (value: string | boolean): void =>
      on.change({ switches: { ...switches, [group]: { ...switches[group], [key]: value } } });
    const read = (now: Look): unknown =>
      Object.entries(now.switches[group]).find(([k]) => k === key)?.[1];
    if (!values) {
      const box = tick(parent, key, words);
      box.addEventListener('change', () => change(box.checked));
      return (now) => {
        box.checked = read(now) === true;
      };
    }
    const choice = buildChoice(words, values, change);
    parent.append(choice.button);
    return (now) => {
      choice.set(String(read(now)));
      const { direction } = now.switches.layout;
      choice.button.disabled =
        (key === 'toolRow' && direction === 'horizontal') ||
        (key === 'toolColumn' && direction === 'vertical');
    };
  }

  const parts: HTMLInputElement[] = [];
  const showGroups = SWITCH_GROUPS.map(({ title, tool, parts: names, switches: list }) => {
    const fieldset = group(title, 'live-ticks');
    for (const [part, name] of Object.entries(names)) {
      const box = tick(fieldset, part, name);
      parts.push(box);
      box.addEventListener('change', () => {
        const hidden = parts.filter(({ checked }) => !checked);
        on.change({ hide: hidden.map(({ value }) => value as EditorPart) });
      });
    }
    const show = list.map((one) => addSwitch(fieldset, one));
    return (look: Look): void => {
      if (tool) fieldset.disabled = !look.tools.includes(tool);
      for (const showOne of show) showOne(look);
    };
  });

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
      switches = look.switches;
      for (const showGroup of showGroups) showGroup(look);
      corners.set(look.corners);
      format.set(look.format);
      strip.checked = look.strip;
    },
  };
}
