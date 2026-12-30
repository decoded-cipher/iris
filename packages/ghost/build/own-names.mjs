/**
 * Finds the names of properties that nothing outside the editor sees, which the build for Ghost
 * may shorten. `node packages/ghost/build/own-names.mjs` writes them to `own-names.txt`. The build
 * only shortens what is in that file, so a new name stays as it is until somebody runs this.
 */

import { readdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseSync, transformWithOxc } from 'vite';

const root = fileURLToPath(new URL('../../..', import.meta.url));
export const LIST = fileURLToPath(new URL('./own-names.txt', import.meta.url));

/** Source whose names a page, a saved file or the browser's storage has. Every word in it stays. */
const SEEN_OUTSIDE = [
  /^ghost\/src\//,
  /^editor\/src\/(index|types|element|react|english|default-presets|look|saved-edits|custom-tools)\.ts$/,
  /^ui\/src\/(kit|choices|icons|english|errors)\.ts$/,
  /^ui\/src\/(preferences|settings|plugins\/custom)\//,
  /\/(text|emoji-text|storage|library-storage|upload)\.ts$/,
  /^core\/src\/(edits|history)\//,
  /\/state\.ts$/,
];
/** What people read or run against the editor. */
const OTHER = ['docs', 'README.md', 'apps/ghost-test/tests', 'apps/playground'];

const files = async (folder, wanted) =>
  (await readdir(join(root, folder), { recursive: true }))
    .filter((path) => wanted.test(path) && !/(^|\/)(node_modules|dist)\//.test(path))
    .map((path) => join(root, folder, path));
const wordsIn = (text) => text.match(/[\w$]+/g) ?? [];

/** Every node of a file's syntax tree. */
function* nodesOf(node) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (const child of node) yield* nodesOf(child);
    return;
  }
  if (node.type) yield node;
  for (const child of Object.values(node)) yield* nodesOf(child);
}

export async function findOwnNames() {
  const used = new Set();
  const taken = new Set();
  const take = (text) => {
    for (const word of wordsIn(text)) taken.add(word);
  };

  const sources = await files('packages', /^\w+\/src\/.*\.ts$/);
  for (const path of sources.filter((path) => !/\.test\.ts$|stub-|\.d\.ts$/.test(path))) {
    const text = await readFile(path, 'utf8');
    const name = path.slice(join(root, 'packages/').length);
    if (SEEN_OUTSIDE.some((pattern) => pattern.test(name)) || text.includes('localStorage')) {
      take(text);
      continue;
    }
    const { code } = await transformWithOxc(text, path);
    for (const node of nodesOf(parseSync('file.js', code).program)) {
      // A name used as text somewhere may be compared with, or shown.
      if (node.type === 'Literal' && typeof node.value === 'string') take(node.value);
      if (node.type === 'TemplateElement') take(node.value.raw);
      if (node.type === 'MemberExpression' && !node.computed) {
        used.add(node.property.name);
        // It becomes an attribute, which the styles look for.
        if (node.object.property?.name === 'dataset') take(node.property.name);
      }
      if (/^(Property|MethodDefinition|PropertyDefinition)$/.test(node.type) && !node.computed) {
        used.add(node.key.name);
      }
    }
  }
  for (const place of OTHER) {
    const paths = /\.\w+$/.test(place)
      ? [join(root, place)]
      : await files(place, /\.(ts|tsx|js|mjs|html|md|css)$/);
    for (const path of paths) take(await readFile(path, 'utf8'));
  }
  // The names of the language and of the browser.
  const types = dirname(createRequire(import.meta.url).resolve('typescript'));
  for (const file of await readdir(types)) {
    if (/^lib\..*\.d\.ts$/.test(file)) take(await readFile(join(types, file), 'utf8'));
  }
  return [...used].filter((name) => name?.length > 3 && !taken.has(name)).sort();
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const names = await findOwnNames();
  await writeFile(LIST, `${names.join('\n')}\n`);
  process.stdout.write(`${names.length} names.\n`);
}
