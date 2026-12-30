/** What is around the live editor: the buttons that lead to it, and the first lines of code. */

import { icon } from 'iris-editor-ui';
import { TOOLS } from './content.js';
import { element } from './dom.js';
import { highlight } from './highlight.js';
import { choosePhoto, openOwn, openTool } from './live.js';
import { PLAIN_LOOK } from './look.js';
import { lookCode } from './look-code.js';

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
element('code').innerHTML = highlight(lookCode({ ...PLAIN_LOOK, theme: 'light' }, 'js'));

page.addEventListener('dragover', (event) => event.preventDefault());
page.addEventListener('drop', (event) => {
  // The editor takes those dropped on it by itself, unless that is switched off.
  const isOnEditor = event.target instanceof Element && event.target.closest('#live-editor');
  event.preventDefault();
  if (!isOnEditor) openOwn(event.dataTransfer?.files[0]);
});
