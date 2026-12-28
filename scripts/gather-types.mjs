#!/usr/bin/env node
/**
 * Runs in `packages/editor` after its build. Its types name the engine and the interface, which
 * are not packages of their own. This puts the files they need beside them, and drops the rest.
 */
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join, relative, resolve } from 'node:path';

const out = resolve('dist');
const inner = { core: resolve('../core/dist'), ui: resolve('../ui/dist') };
const IMPORT = /\b(import|export)\s+(type\s+)?\{([^}]*)\}\s+from\s+'([^']+)'/g;

const typesOf = (path) => path.replace(/\.js$/, '.d.ts');
const namesIn = (list) =>
  list
    .split(',')
    .map((name) => name.trim())
    .filter(Boolean);

/** Which file each name of an inner package's front comes from. */
async function readFront(folder) {
  const names = new Map();
  for (const [, , , list, from] of (await readFile(join(folder, 'index.d.ts'), 'utf8')).matchAll(
    IMPORT,
  )) {
    for (const name of namesIn(list)) {
      names.set(name.replace(/^type\s+/, ''), join(folder, typesOf(from)));
    }
  }
  return names;
}

const fronts = { core: await readFront(inner.core), ui: await readFront(inner.ui) };

/** Where a file of the build goes. */
function placeOf(file) {
  const found = Object.entries(inner).find(([, folder]) => file.startsWith(folder));
  return found ? join(out, found[0], relative(found[1], file)) : file;
}

const done = new Map();

async function take(file) {
  if (done.has(file)) return;
  done.set(file, '');
  const wanted = [];
  const pathTo = (target) => {
    wanted.push(target);
    const path = relative(dirname(placeOf(file)), placeOf(target)).replace(/\.d\.ts$/, '.js');
    return path.startsWith('.') ? path : `./${path}`;
  };
  const text = (await readFile(file, 'utf8')).replace(IMPORT, (line, word, type, list, from) => {
    if (from.startsWith('.')) {
      const path = pathTo(resolve(dirname(file), typesOf(from)));
      return `${word} ${type ?? ''}{${list}} from '${path}'`;
    }
    const [, name, part] = from.match(/^iris-editor-(core|ui)(?:\/(.+))?$/) ?? [];
    if (!name) return line;
    if (part)
      return `${word} ${type ?? ''}{${list}} from '${pathTo(join(inner[name], `${part}.d.ts`))}'`;
    const byFile = new Map();
    for (const one of namesIn(list)) {
      const source = fronts[name].get(one.replace(/^type\s+/, '').split(/\s+as\s+/)[0]);
      if (!source) throw new Error(`${file}: ${one} isn't in ${from}`);
      byFile.set(source, [...(byFile.get(source) ?? []), one]);
    }
    return [...byFile]
      .map(
        ([source, ones]) => `${word} ${type ?? ''}{ ${ones.join(', ')} } from '${pathTo(source)}'`,
      )
      .join(';\n');
  });
  done.set(file, text);
  for (const target of wanted) await take(target);
}

const { exports } = JSON.parse(await readFile('package.json', 'utf8'));
for (const entry of Object.values(exports)) if (entry.types) await take(resolve(entry.types));

for (const file of await readdir(out, { recursive: true })) {
  if (file.endsWith('.d.ts')) await rm(join(out, file));
}
for (const [file, text] of done) {
  await mkdir(dirname(placeOf(file)), { recursive: true });
  await writeFile(placeOf(file), text);
}
