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
  button.innerHTML = icon(tool.id, { width: 20, height: 20, 'stroke-width': 1.75 });
  const name = document.createElement('strong');
  name.textContent = tool.name;
  const text = document.createElement('span');
  text.textContent = tool.text;
  button.append(name, text);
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
