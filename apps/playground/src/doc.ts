/** The guides are only text. This adds a Copy button to each piece of code. */

import './theme.js';
import { copyText } from './dom.js';

for (const box of document.querySelectorAll('.doc-code')) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'doc-copy';
  button.textContent = 'Copy';
  button.addEventListener('click', () => {
    void copyText(button, box.querySelector('code')?.textContent ?? '');
  });
  box.append(button);
}
