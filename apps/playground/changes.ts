/** The change log as a page: the newest version is open, the others are folded. */

import { slug } from './markdown.js';
import { escapeHtml } from './src/highlight.js';

const HEADING = /^(\d+\.\d+\.\d+\S*): (.+)$/;
const DATE = /^\d+ [A-Z][a-z]+ \d{4}$/;
/** A line of bold text alone, which starts a group. GitHub shows it better than a heading. */
const GROUP = /^\*\*(.+)\*\*$/m;

export function writeChanges(markdown: string, toHtml: (text: string) => string): string {
  const [, ...versions] = markdown.split(/^## /m);
  return versions
    .map((part, index) => {
      const [heading = '', , date = '', ...lines] = part.split('\n');
      const [, version, title] = HEADING.exec(heading) ?? [];
      if (!version || !title || !DATE.test(date)) {
        throw new Error(`CHANGELOG.md: "${heading}" needs a title, and a date below it`);
      }
      // The names of the groups are at every second place.
      const [intro = '', ...groups] = lines.join('\n').split(GROUP);
      let text = toHtml(intro);
      for (let at = 0; at < groups.length; at += 2) {
        const name = escapeHtml(groups[at] ?? '');
        text += `<section><h3>${name}</h3>${toHtml(groups[at + 1] ?? '')}</section>`;
      }
      const isNewest = index === 0;
      return `<details class="change"${isNewest ? ' open' : ''}>
        <summary>
          <p><strong>v${version}</strong>${isNewest ? ' <b>Latest</b>' : ''} <span>${date}</span></p>
          <h2>${escapeHtml(title)}</h2>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
        </summary>
        <div id="${slug(version)}">${text}</div>
      </details>`;
    })
    .join('');
}
