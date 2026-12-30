#!/usr/bin/env node
/**
 * Writes the emoji of the picker to `packages/ui/src/plugins/sticker/emoji-list.txt`, from
 * `unicode-emoji-json` (MIT). Run it with `pnpm gen:emoji`.
 *
 * One group a line: its id, its emoji and their names, with a tab in between. The emoji are
 * apart from the names because the file gets smaller that way.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const source = createRequire(import.meta.url).resolve('unicode-emoji-json/data-by-group.json');
const out = fileURLToPath(
  new URL('../packages/ui/src/plugins/sticker/emoji-list.txt', import.meta.url),
);

const groups = JSON.parse(await readFile(source, 'utf8'));
const lines = groups.map(({ slug, emojis }) => {
  if (emojis.some(({ emoji, name }) => /\s/.test(emoji) || /[\t\n|]/.test(name))) {
    throw new Error(`A sign that parts the list is in the group ${slug}.`);
  }
  return [
    slug,
    emojis.map(({ emoji }) => emoji).join(' '),
    emojis.map(({ name }) => name).join('|'),
  ].join('\t');
});
await writeFile(out, `${lines.join('\n')}\n`);
console.log(`${groups.flatMap(({ emojis }) => emojis).length} emoji in ${groups.length} groups.`);
