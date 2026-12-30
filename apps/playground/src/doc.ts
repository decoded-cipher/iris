/** The guides are only text. This makes the Copy buttons work, and says which part is being read. */

import './theme.js';
import { copyText } from './dom.js';

document.addEventListener('click', ({ target }) => {
  const button = (target as Element).closest<HTMLButtonElement>('.doc-copy');
  const code = button?.closest('.doc-code')?.querySelector('code');
  if (button && code) void copyText(button, code.textContent);
});

const guides = document.getElementById('guides');
guides?.addEventListener('click', ({ target }) => {
  if ((target as Element).closest('a')) guides.hidePopover();
});

/** Older browsers don't open a closed card for a link to what is in it. */
function openCard(): void {
  const target = document.getElementById(decodeURIComponent(location.hash.slice(1)));
  const card = target?.closest('details');
  if (!card || card.open) return;
  card.open = true;
  target?.scrollIntoView();
}
addEventListener('hashchange', openCard);
openCard();

const headings = [...document.querySelectorAll('.doc-text > h2')];
const part = document.getElementById('part');
let shown: Element | undefined;

function showPart(): void {
  const { scrollHeight, clientHeight, scrollTop } = document.documentElement;
  // The last part may be too short to ever reach the top.
  const isAtEnd = scrollTop > 0 && scrollTop + clientHeight >= scrollHeight - 2;
  const current = isAtEnd
    ? headings.at(-1)
    : headings.filter((heading) => heading.getBoundingClientRect().top < clientHeight / 4).at(-1);
  if (current === shown) return;
  shown = current;
  if (part) part.textContent = current?.textContent ?? '';
  for (const link of document.querySelectorAll('.doc-pages ul ul a')) {
    if (link.getAttribute('href') === `#${current?.id}`) {
      link.setAttribute('aria-current', 'true');
      // Only in the list: `scrollIntoView` would move the page too.
      if (guides) keepInView(link, guides);
    } else link.removeAttribute('aria-current');
  }
}

function keepInView(link: Element, list: HTMLElement): void {
  const place = link.getBoundingClientRect();
  const frame = list.getBoundingClientRect();
  if (place.top < frame.top) list.scrollTop += place.top - frame.top;
  if (place.bottom > frame.bottom) list.scrollTop += place.bottom - frame.bottom;
}

if (headings.length > 0) {
  addEventListener('scroll', showPart, { passive: true });
  addEventListener('resize', showPart);
  showPart();
}
