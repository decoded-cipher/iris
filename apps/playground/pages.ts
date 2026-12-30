/** Fills the pages of the site: the parts they share, and the guides from `docs`. */

import { readFileSync } from 'node:fs';
import { posix, relative, resolve } from 'node:path';
import type { Plugin } from 'vite';
import { writeChanges } from './changes.js';
import { type Heading, partOf, render } from './markdown.js';
import { escapeHtml } from './src/highlight.js';

const site = import.meta.dirname;
const repository = resolve(site, '../..');
const GITHUB = 'https://github.com/decoded-cipher/iris/blob/master/';

interface Page {
  /** The page on the site, and the file its text comes from. */
  readonly file: string;
  readonly source: string;
  /** Only the part under this heading. */
  readonly part?: string;
  readonly title: string;
  readonly about: string;
}

const GUIDES: readonly Page[] = [
  {
    file: 'docs/index.html',
    source: 'README.md',
    part: 'Add it to your page',
    title: 'Get started',
    about: 'Put the editor on your page, with or without a build step.',
  },
  {
    file: 'docs/pictures.html',
    source: 'docs/pictures.md',
    title: 'Open and save',
    about: 'Pictures from a device or your server, and back again.',
  },
  {
    file: 'docs/frameworks.html',
    source: 'docs/frameworks.md',
    title: 'Frameworks',
    about: 'React, Vue, Svelte, Angular, Alpine, jQuery, or no framework at all.',
  },
  {
    file: 'docs/api.html',
    source: 'docs/api.md',
    title: 'Options and methods',
    about: 'Everything you can set, call and listen to, and how to save edits.',
  },
  {
    file: 'docs/customize.html',
    source: 'docs/customize.md',
    title: 'Customise',
    about: 'Your own look, words and icons, and tools of your own.',
  },
  {
    file: 'docs/ghost.html',
    source: 'docs/ghost.md',
    title: 'Ghost',
    about: 'Edit pictures right inside the Ghost editor.',
  },
];

const CHANGES: Page = {
  file: 'changes.html',
  source: 'CHANGELOG.md',
  title: 'Changes',
  about: 'What is new in each version.',
};

const PAGES: readonly Page[] = [...GUIDES, CHANGES];

/** Every page of the site, for the build. */
export const FILES = ['index.html', ...PAGES.map(({ file }) => file)];

/** The version the editor on the page has. */
const { version } = JSON.parse(
  readFileSync(resolve(repository, 'packages/editor/package.json'), 'utf8'),
) as { version: string };

const read = (...path: string[]): string => readFileSync(resolve(...path), 'utf8');

/** `docs/index.html` is `docs/`, and `docs/ghost.html` is `docs/ghost`: GitHub Pages and Vite find it. */
const addressOf = (file: string): string => file.replace(/(index)?\.html$/, '');

/** Where a link in a guide leads on the site: to the page made from that file, or to GitHub. */
function follow(page: Page, root: string, href: string): string {
  if (/^(https?:|#)/.test(href)) return href;
  const [path = '', id] = href.split('#');
  const source = posix.join(posix.dirname(page.source), path);
  const hash = id ? `#${id}` : '';
  const target = PAGES.find((other) => other.source === source);
  return target ? `${root}${addressOf(target.file)}${hash}` : `${GITHUB}${source}${hash}`;
}

function pageList(page: Page, root: string, headings: readonly Heading[]): string {
  if (!GUIDES.includes(page)) return '';
  const items = GUIDES.map((other) => {
    const isHere = other === page;
    const parts = headings
      .filter(({ level }) => isHere && level === 2)
      .map(({ id, html }) => `<li><a href="#${id}">${html}</a></li>`);
    const link = `<a href="${root}${addressOf(other.file)}"${isHere ? ' aria-current="page"' : ''}>${other.title}</a>`;
    return `<li>${link}${parts.length > 0 ? `<ul>${parts.join('')}</ul>` : ''}</li>`;
  });
  return `<nav class="doc-pages" aria-label="Guides"><ul>${items.join('')}</ul></nav>`;
}

function nextLink(page: Page, root: string): string {
  const next = GUIDES[GUIDES.indexOf(page) + 1];
  if (!GUIDES.includes(page) || !next) return '';
  return `<p class="doc-next"><a class="page-button" href="${root}${addressOf(next.file)}">Next: ${next.title}</a></p>`;
}

function writeGuide(page: Page, root: string): string {
  const markdown = read(repository, page.source);
  const text = page.part ? partOf(markdown, page.part) : markdown;
  const toHtml = (part: string) => render(part, (href) => escapeHtml(follow(page, root, href)));
  const { html, headings } = toHtml(text);
  const fields: Record<string, string> = {
    title: page.title,
    about: page.about,
    pages: pageList(page, root, headings),
    text:
      page === CHANGES
        ? writeChanges(text, (part) => toHtml(part).html)
        : // The page has a title of its own.
          html.replace(/^<h1.*?<\/h1>/s, ''),
    next: nextLink(page, root),
  };
  return read(site, 'parts/doc.html').replace(
    /\{\{(title|about|pages|text|next)\}\}/g,
    (_, name) => fields[name] ?? '',
  );
}

export function pages(): Plugin {
  return {
    name: 'iris-pages',
    transformIndexHtml: {
      order: 'pre',
      handler(html, { filename }) {
        const file = relative(site, filename);
        const page = PAGES.find((other) => other.file === file);
        const root = file.includes('/') ? '../' : './';
        return (page ? writeGuide(page, root) : html)
          .replace(/<!-- part: (\w+) -->/g, (_, name) => read(site, `parts/${name}.html`))
          .replace(/ data-page="(\w+)"/g, (_, name) =>
            file.startsWith(name) ? ' aria-current="true"' : '',
          )
          .replaceAll('{{root}}', root)
          .replaceAll('{{address}}', addressOf(file))
          .replaceAll('{{version}}', version);
      },
    },
  };
}
