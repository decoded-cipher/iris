/** The editor in the page itself, with switches for its size and look. */

import type { EditorInstance, SavedEdits } from 'iris-editor';
import { firstEdits, photoUrl, SAMPLES, type Sample, SEE_THROUGH, SETUPS } from './content.js';
import { copyText, downloadFile, element, formatBytes } from './dom.js';
import { highlight } from './highlight.js';
import { FIRST_LOOK, type Look, lookOptions, lookVariables } from './look.js';
import { lookCode, type Way } from './look-code.js';
import { buildPanel } from './panel.js';
import { isDark, onThemeChange } from './theme.js';

const section = element('live');
const stage = element('live-stage');
const place = element('live-editor');
const start = element<HTMLButtonElement>('live-start');
const panel = element('live-panel');
const code = element('live-code-text');
const copy = element<HTMLButtonElement>('live-copy');
const setups = element('live-setups');
const fileInput = element<HTMLInputElement>('live-file');
const status = element('live-status');
const download = element<HTMLButtonElement>('live-download');
const star = element('live-star');

const pageTheme = (): Look['theme'] => (isDark() ? 'dark' : 'light');
let look: Look = { ...FIRST_LOOK, theme: pageTheme() };
let way: Way = 'js';
let editor: EditorInstance | null = null;
/** What the editor was opened with; most of a look is only read then. */
let opened = look;
let photo: string | File = photoUrl(SAMPLES[0]);
let saved: File | null = null;

// ----- The editor -----

/** One change at a time: each needs the picture and the edits the one before left. */
let queue: Promise<void> = Promise.resolve();
function next(change: () => Promise<void>, problem: string): void {
  queue = queue.then(change).catch(() => {
    status.textContent = problem;
  });
}

function dress({ element }: EditorInstance): void {
  element.dataset.theme = look.theme;
  for (const name of ['--iris-accent', '--iris-radius']) {
    element.style.setProperty(name, lookVariables(look)[name] ?? null);
  }
}

const openedTool = (): string =>
  editor?.element.querySelector<HTMLElement>('[data-utility-id][aria-selected="true"]')?.dataset
    .utilityId ?? '';

/** Puts a new editor over the one before, which stays until the picture shows. */
async function open(
  src: string | File,
  edits: SavedEdits | null,
  tool = openedTool(),
): Promise<void> {
  const { openEditor } = await import('./editor.js');
  const before = editor;
  const container = document.createElement('div');
  place.append(container);
  const wanted = look;
  const made = openEditor({
    container,
    src,
    edits,
    tool: look.tools.includes(tool) ? tool : undefined,
    ...lookOptions(look),
  });
  dress(made);
  try {
    await new Promise<void>((resolve, reject) => {
      made.on('load', () => resolve());
      made.on('loaderror', ({ message }) => reject(new Error(message)));
    });
  } catch (error) {
    made.destroy();
    container.remove();
    throw error;
  }
  made.on('process', ({ dest }) => showSaved(dest));
  made.on('load', ({ file }) => {
    if (file) showPhoto(file);
  });
  editor = made;
  opened = wanted;
  before?.destroy();
  while (container.previousSibling) container.previousSibling.remove();
  stage.classList.add('is-ready');
}

/** Which photo is open now, without anything saved of it. */
function showPhoto(src: string | File): void {
  photo = src;
  showLook();
  showSaved(null);
}

const isUpToDate = (): boolean =>
  (['tools', 'hide', 'format', 'strip', 'switches'] as const).every(
    (key) => look[key] === opened[key],
  );

let latest = 0;
function openPhoto(src: string | File, edits: SavedEdits | null = null, tool?: string): void {
  const turn = ++latest;
  next(async () => {
    if (turn !== latest) return;
    // Without an editor the first photo couldn't be opened.
    if (editor && isUpToDate()) {
      await editor.load(src, { edits });
      if (tool) showTool(tool);
    } else await open(src, edits, tool);
    showPhoto(src);
  }, "That photo can't be opened. Try a JPEG, PNG or WebP photo.");
}

function openSample(sample: Sample, tool?: string): void {
  openPhoto(photoUrl(sample), firstEdits(sample), tool);
}

export const choosePhoto = (): void => fileInput.click();

/** The visitor's own photo, wherever on the page it was chosen or dropped. */
export function openOwn(file: File | undefined): void {
  if (!file) return;
  showEditor();
  openPhoto(file);
}

/** Opens a tool where the visitor can see it, also one that was unticked. */
export function openTool(id: string): void {
  showEditor();
  // A fill shows in nothing else, and a photo of the visitor's own stays.
  if (id === 'fill' && typeof photo === 'string' && photo !== photoUrl(SEE_THROUGH)) {
    openSample(SEE_THROUGH);
  }
  if (!look.tools.includes(id)) change({ tools: FIRST_LOOK.tools });
  next(async () => showTool(id), '');
}

function showTool(id: string): void {
  editor?.element.querySelector<HTMLElement>(`[data-utility-id="${id}"]`)?.click();
}

/** As in `live.css`: there the editor alone fills the screen. */
const isPhone = matchMedia('(max-width: 480px)');

function showEditor(): void {
  (isPhone.matches ? stage : section).scrollIntoView();
  rest(false);
}

function showSaved(file: File | null): void {
  saved = file;
  download.hidden = star.hidden = !file;
  status.textContent = file ? `Saved, ${formatBytes(file.size)}. You can keep editing.` : '';
}

// ----- Its look -----

function showLook(changes: Partial<Look> = {}): void {
  look = { ...look, ...changes };
  stage.dataset.theme = look.theme;
  code.innerHTML = highlight(lookCode(look, way));
  if (editor) dress(editor);
  for (const button of section.querySelectorAll<HTMLButtonElement>('[data-theme-choice]')) {
    button.setAttribute('aria-pressed', String(look.theme === button.value));
  }
  for (const choice of setups.querySelectorAll('input')) {
    choice.checked = choice.value === setupKey(look);
  }
  switches.show(look, photo);
}

const setupKey = ({ tools, hide }: Pick<Look, 'tools' | 'hide'>): string => `${tools};${hide}`;

/** What is only read when an editor opens needs a new one. It goes on where the old one was. */
function change(changes: Partial<Look>): void {
  showLook(changes);
  if (isUpToDate()) return;
  next(async () => {
    // Several ticks in a row need only the last.
    if (!editor || isUpToDate()) return;
    await open(photo, await editor.getEdits());
  }, "That couldn't be changed. Reload the page to try again.");
}

const switches = buildPanel(element('live-customise'), {
  change,
  sample: openSample,
  own: choosePhoto,
});

for (const { name, tools: ids, hide = [], sample } of SETUPS) {
  const label = document.createElement('label');
  const choice = document.createElement('input');
  choice.type = 'radio';
  choice.name = 'setup';
  choice.value = setupKey({ tools: ids, hide });
  label.append(choice, name);
  setups.append(label);
  choice.addEventListener('change', () => {
    // Not `change`, which would open the photo before in a new editor first.
    showLook({ tools: ids, hide });
    openSample(sample, ids[0]);
  });
}

for (const button of section.querySelectorAll<HTMLButtonElement>('[data-theme-choice]')) {
  button.addEventListener('click', () => showLook({ theme: button.value as Look['theme'] }));
}
onThemeChange(() => showLook({ theme: pageTheme() }));

fileInput.addEventListener('change', () => {
  const file = fileInput.files?.[0];
  fileInput.value = '';
  openOwn(file);
});

// ----- The bar and the panel -----

/** Buttons of which one is pressed. */
function chooseOne(name: 'screen' | 'way', onChoose: (value: string) => void): void {
  const buttons = section.querySelectorAll<HTMLButtonElement>(`[data-${name}]:is(button)`);
  for (const button of buttons) {
    button.addEventListener('click', () => {
      for (const other of buttons) other.setAttribute('aria-pressed', String(other === button));
      onChoose(button.dataset[name] ?? '');
    });
  }
}
chooseOne('screen', (screen) => {
  stage.dataset.screen = screen;
});
chooseOne('way', (chosen) => {
  way = chosen as Way;
  showLook();
});

const panelButtons = section.querySelectorAll<HTMLButtonElement>('[data-panel]');
for (const button of panelButtons) {
  button.addEventListener('click', () => {
    const isOpen = button.getAttribute('aria-expanded') === 'true';
    panel.hidden = isOpen;
    panel.dataset.show = button.dataset.panel;
    for (const other of panelButtons) {
      other.setAttribute('aria-expanded', String(other === button && !isOpen));
    }
  });
}

copy.addEventListener('click', () => void copyText(copy, code.textContent ?? ''));
download.addEventListener('click', () => {
  if (saved) downloadFile(saved);
});

// Under a finger the editor would swallow every scroll, so on touch it waits for a tap.
const isTouch = matchMedia('(pointer: coarse)');
function rest(isResting: boolean): void {
  start.hidden = !isResting;
  place.inert = isResting;
}
start.addEventListener('click', () => {
  if (isPhone.matches) showEditor();
  else rest(false);
});
isTouch.addEventListener('change', () => rest(isTouch.matches));
rest(isTouch.matches);
new IntersectionObserver(([entry]) => {
  if (isTouch.matches && !entry?.isIntersecting) rest(true);
}).observe(stage);

const nearby = new IntersectionObserver(
  ([entry]) => {
    if (!entry?.isIntersecting) return;
    nearby.disconnect();
    next(
      () => open(photo, firstEdits(SAMPLES[0])),
      "The editor didn't load. Check your connection and reload the page.",
    );
  },
  { rootMargin: '600px' },
);
nearby.observe(stage);
showLook();
