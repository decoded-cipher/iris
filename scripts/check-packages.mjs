#!/usr/bin/env node
/**
 * Packs every package as for npm and looks at what a page would get: the notices, every file
 * the exports name, and nothing that points outside. Run `pnpm build` first.
 */
import { execFile } from 'node:child_process';
import { access, mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const run = promisify(execFile);
const root = fileURLToPath(new URL('..', import.meta.url));
const problems = [];

/** The code, its types and styles, Ghost's emoji list, and what npm or the licence asks for. */
const BELONGS =
  /^(package\.json|LICENSE|(README|THIRD-PARTY-NOTICES)\.md|dist\/.+\.(js|d\.ts|css)|dist\/emoji\.txt)$/;
const TEST = /(^|\/)test-|\.(test|spec)\./;

/** Every file an `exports` field names. */
const targetsOf = (entry) =>
  typeof entry === 'string' ? [entry] : Object.values(entry).flatMap(targetsOf);

async function check(name, out) {
  await run('pnpm', ['pack', '--pack-destination', out], { cwd: join(root, 'packages', name) });
  const file = (await readdir(out)).find((entry) => entry.endsWith('.tgz'));
  await run('tar', ['-xzf', join(out, file), '-C', out]);
  const folder = join(out, 'package');
  const files = (await readdir(folder, { recursive: true, withFileTypes: true }))
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name).slice(folder.length + 1));
  const complain = (text) => problems.push(`${name}: ${text}`);

  for (const needed of ['README.md', 'LICENSE', 'THIRD-PARTY-NOTICES.md']) {
    if (!files.includes(needed)) complain(`has no ${needed}`);
  }
  for (const extra of files.filter((path) => !BELONGS.test(path) || TEST.test(path))) {
    complain(`has ${extra}`);
  }
  const manifest = await readFile(join(folder, 'package.json'), 'utf8');
  if (/workspace:|iris-editor-(core|ui)/.test(manifest))
    complain('needs a part of this repository');
  for (const target of targetsOf(JSON.parse(manifest).exports)) {
    await access(join(folder, target)).catch(() => complain(`exports ${target}, which is missing`));
  }
  for (const path of files.filter((path) => /\.(js|d\.ts)$/.test(path))) {
    const text = await readFile(join(folder, path), 'utf8');
    if (/['"]iris-editor-(core|ui)/.test(text)) complain(`${path} needs a part of this repository`);
    if (/\/\/# sourceMappingURL=\S+\.map\s*$/.test(text)) complain(`${path} names a missing map`);
    if (path.endsWith('.d.ts') && text.includes('<reference path'))
      complain(`${path} needs a file`);
  }
  console.log(`  ${JSON.parse(manifest).name.padEnd(20)} ${files.length} files`);
}

for (const name of ['editor', 'ghost']) {
  const out = await mkdtemp(join(tmpdir(), 'iris-package-'));
  try {
    await check(name, out);
  } finally {
    await rm(out, { recursive: true });
  }
}
// Its types are gathered from three folders, so see that nothing they name is missing.
const options = ['--strict', '--skipLibCheck', 'false', '--module', 'esnext'];
options.push('--moduleResolution', 'bundler', '--target', 'es2022', '--types', 'react');
const entries = ['index', 'element', 'react', 'english'].map((name) => `dist/${name}.d.ts`);
await run('pnpm', ['exec', 'tsc', '--noEmit', '--ignoreConfig', ...options, ...entries], {
  cwd: join(root, 'packages', 'editor'),
}).catch(({ stdout }) => problems.push(`editor: ${stdout}`));

if (problems.length > 0) {
  console.error(`\nFAIL:\n${problems.join('\n')}`);
  process.exit(1);
}
console.log('\nOK: ready to publish.');
