/** Turns the guides in `docs` into HTML: the parts of Markdown that they use, and no more. */

import { escapeHtml, highlight } from './src/highlight.js';

export interface Heading {
  readonly level: number;
  readonly id: string;
  readonly html: string;
}
export interface Rendered {
  readonly html: string;
  readonly headings: readonly Heading[];
}

/** The same ids as on GitHub, so that links to a part work in both places. */
export function slug(heading: string): string {
  const words = heading.toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '');
  return words.trim().replaceAll(' ', '-');
}

/** One part of a document, with its headings moved up: its own becomes the title. */
export function partOf(markdown: string, title: string): string {
  const lines: string[] = [];
  let level = 0;
  let isCode = false;
  for (const line of markdown.split('\n')) {
    if (line.startsWith('```')) isCode = !isCode;
    const marks = isCode ? '' : (/^#+(?= )/.exec(line)?.[0] ?? '');
    if (level === 0) {
      if (marks && line === `${marks} ${title}`) level = marks.length;
      else continue;
    } else if (marks && marks.length <= level) break;
    lines.push(marks ? line.slice(level - 1) : line);
  }
  if (level === 0) throw new Error(`There is no heading "${title}"`);
  return lines.join('\n');
}

export function render(markdown: string, link: (href: string) => string): Rendered {
  const headings: Heading[] = [];

  function inline(text: string): string {
    const parts = /`([^`]+)`|\[((?:[^\]`]|`[^`]*`)+)\]\(([^)]+)\)|\*\*(.+?)\*\*/g;
    let html = '';
    let at = 0;
    for (const match of text.matchAll(parts)) {
      const [all, code, label, href, bold] = match;
      html += escapeHtml(text.slice(at, match.index));
      if (code) html += `<code>${escapeHtml(code)}</code>`;
      else if (label && href) html += `<a href="${link(href)}">${inline(label)}</a>`;
      else html += `<strong>${inline(bold ?? '')}</strong>`;
      at = match.index + all.length;
    }
    return html + escapeHtml(text.slice(at));
  }

  function table(rows: readonly string[]): string {
    const cells = (row: string): string[] =>
      row
        .replace(/^\||\|$/g, '')
        .split('|')
        .map((cell) => inline(cell.trim()));
    const [head = '', , ...body] = rows;
    const names = cells(head).map((cell) => `<th scope="col">${cell}</th>`);
    const lines = body.map(
      (row) =>
        `<tr>${cells(row)
          .map((cell) => `<td>${cell}</td>`)
          .join('')}</tr>`,
    );
    // A wide one scrolls, and only by keyboard if it can have the focus.
    return `<div class="doc-table" tabindex="0"><table><thead><tr>${names.join('')}</tr></thead><tbody>${lines.join('')}</tbody></table></div>`;
  }

  function list(lines: readonly string[]): string {
    const isNumbered = /^\d/.test(lines[0] ?? '');
    const items: string[][] = [];
    for (const line of lines) {
      const marker = /^(?:-|\d+\.) +/.exec(line);
      if (marker) items.push([line.slice(marker[0].length)]);
      else items.at(-1)?.push(line.replace(/^ {1,3}/, ''));
    }
    const html = items.map((item) => {
      const inside = blocks(item);
      return `<li>${inside.replace(/^<p>(.*?)<\/p>/s, '$1')}</li>`;
    });
    return isNumbered ? `<ol>${html.join('')}</ol>` : `<ul>${html.join('')}</ul>`;
  }

  function blocks(lines: readonly string[]): string {
    let html = '';
    let at = 0;
    /** The lines from here on for which `isIn` holds. */
    const take = (isIn: (line: string, index: number) => boolean): string[] => {
      const start = at;
      while (at < lines.length && isIn(lines[at] ?? '', at)) at++;
      return lines.slice(start, at);
    };
    while (at < lines.length) {
      const line = lines[at] ?? '';
      const heading = /^(#+) (.+)$/.exec(line);
      if (line.trim() === '') {
        at++;
      } else if (line.startsWith('```')) {
        at++;
        const code = take((next) => !next.startsWith('```')).join('\n');
        at++;
        html += `<div class="doc-code"><pre tabindex="0"><code>${highlight(code)}</code></pre></div>`;
      } else if (heading?.[1] && heading[2]) {
        at++;
        const level = heading[1].length;
        const id = slug(heading[2]);
        headings.push({ level, id, html: inline(heading[2]) });
        html += `<h${level} id="${id}">${inline(heading[2])}</h${level}>`;
      } else if (line.startsWith('|')) {
        html += table(take((next) => next.startsWith('|')));
      } else if (/^(-|\d+\.) /.test(line)) {
        const isItem = (next: string | undefined): boolean =>
          /^(-|\d+\.| {2}) ?\S?/.test(next ?? '');
        html += list(
          take((next, index) => (next === '' ? isItem(lines[index + 1]) : isItem(next))),
        );
      } else {
        const text = take((next) => next !== '' && !/^(#+ |```|\||- |\d+\. )/.test(next));
        html += `<p>${inline(text.join(' '))}</p>`;
      }
    }
    return html;
  }

  const html = blocks(markdown.split('\n'));
  return { html, headings };
}
