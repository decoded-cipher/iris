/** What is around the live editor: the buttons that lead to it, and the first lines of code. */

import { icon } from 'iris-editor-ui';
import { TOOLS } from './content.js';
import { copyText, element } from './dom.js';
import { EXAMPLES } from './examples.js';
import { highlight } from './highlight.js';
import { choosePhoto, openOwn, openTool } from './live.js';

const page = element('page');
const tools = element('tools');

for (const tool of TOOLS) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'page-tool';
  const picture = document.createElement('img');
  Object.assign(picture, { loading: 'lazy', width: 720, height: 540, alt: '' });
  picture.src = `tools/${tool.id}.webp`;
  const name = document.createElement('strong');
  name.innerHTML = icon(tool.id, { width: 18, height: 18, 'stroke-width': 2 });
  name.append(tool.name);
  const text = document.createElement('span');
  text.textContent = tool.text;
  button.append(picture, name, text);
  button.addEventListener('click', () => openTool(tool.id));
  tools.append(button);
}

element('choose').addEventListener('click', choosePhoto);

const ways = element('code-ways').querySelectorAll('button');
const guide = element<HTMLAnchorElement>('code-guide');

function showExample(way: string): void {
  const example = EXAMPLES[way];
  if (!example) return;
  for (const button of ways) button.setAttribute('aria-pressed', String(button.value === way));
  element('code').innerHTML = highlight(example.code);
  element('code-note').textContent = example.note;
  element('code-package').hidden = !!example.hasNoBuild;
  element('code-files').hidden = !example.hasNoBuild;
  const [name, address] = example.guide ?? ['', ''];
  guide.textContent = name ? `Read the ${name} guide` : 'Read the docs';
  guide.href = `./docs/${address}`;
}

for (const button of ways) button.addEventListener('click', () => showExample(button.value));
showExample('js');

for (const button of page.querySelectorAll<HTMLButtonElement>('[data-copy]')) {
  button.addEventListener('click', () => {
    void copyText(button, element(button.dataset.copy ?? '').textContent ?? '');
  });
}

page.addEventListener('dragover', (event) => event.preventDefault());
page.addEventListener('drop', (event) => {
  // The editor takes those dropped on it by itself, unless that is switched off.
  const isOnEditor = event.target instanceof Element && event.target.closest('#live-editor');
  event.preventDefault();
  if (!isOnEditor) openOwn(event.dataTransfer?.files[0]);
});
