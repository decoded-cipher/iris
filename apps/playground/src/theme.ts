/** The light or dark button in the bar. Until it is pressed, the page follows the computer. */

import { element } from './dom.js';

/** Also in `parts/theme.html`. */
const KEY = 'iris-website-theme';
const page = document.documentElement;
const button = element('theme');
const computer = matchMedia('(prefers-color-scheme: dark)');

export const isDark = (): boolean =>
  page.dataset.scheme ? page.dataset.scheme === 'dark' : computer.matches;

/** Without storage the choice lasts until the page is left. */
function remember(scheme: string | null): void {
  try {
    if (scheme) localStorage.setItem(KEY, scheme);
    else localStorage.removeItem(KEY);
  } catch {}
}

const showTheme = (): void => button.setAttribute('aria-pressed', String(isDark()));

export function onThemeChange(run: () => void): void {
  button.addEventListener('click', run);
  computer.addEventListener('change', run);
}

button.addEventListener('click', () => {
  const wantsDark = !isDark();
  // Back to what the computer has: from then on the page follows it again.
  const scheme = wantsDark === computer.matches ? null : wantsDark ? 'dark' : 'light';
  if (scheme) page.dataset.scheme = scheme;
  else delete page.dataset.scheme;
  remember(scheme);
});
onThemeChange(showTheme);
showTheme();
