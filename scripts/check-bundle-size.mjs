#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { readdir, readFile, stat } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliCompressSync, gzipSync } from 'node:zlib';

// `import.meta.dirname` needs Node >=20.11; this works on the repo's >=20.10 floor.
const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const distDir = resolve(repoRoot, 'packages/ghost/dist');

const BUDGET_GZIP_KB = 300;

const targets = [
  { file: 'iris.js', label: 'JS bundle' },
  { file: 'iris.css', label: 'CSS bundle' },
];

let combinedGzip = 0;
const rows = [];
let missing = false;

for (const target of targets) {
  const path = resolve(distDir, target.file);
  try {
    await stat(path);
  } catch {
    rows.push({ label: target.label, missing: true });
    missing = true;
    continue;
  }
  const buf = await readFile(path);
  const gzip = gzipSync(buf, { level: 9 }).byteLength;
  const brotli = brotliCompressSync(buf).byteLength;
  combinedGzip += gzip;
  rows.push({
    label: target.label,
    file: target.file,
    raw: buf.byteLength,
    gzip,
    brotli,
  });
}

const fmt = (bytes) => `${(bytes / 1024).toFixed(2)} KB`;

console.log('Bundle size report');
console.log('──────────────────');
for (const row of rows) {
  if (row.missing) {
    console.log(`  ${row.label.padEnd(12)} — NOT FOUND (run \`pnpm build\` first)`);
    continue;
  }
  console.log(
    `  ${row.label.padEnd(12)} ${row.file.padEnd(14)} raw ${fmt(row.raw).padStart(10)}  gzip ${fmt(
      row.gzip,
    ).padStart(10)}  brotli ${fmt(row.brotli).padStart(10)}`,
  );
}
console.log('──────────────────');
console.log(`  Combined gzip: ${fmt(combinedGzip)}  (budget ${BUDGET_GZIP_KB} KB)`);

if (missing) {
  console.error('\nFAIL: one or more bundle outputs are missing.');
  process.exit(1);
}
if (combinedGzip > BUDGET_GZIP_KB * 1024) {
  const over = combinedGzip - BUDGET_GZIP_KB * 1024;
  console.error(`\nFAIL: combined gzip is over budget by ${fmt(over)}.`);
  process.exit(1);
}
// Ghost can't load any other code. The emoji list is no code, and only downloaded when asked for.
const code = await readFile(resolve(distDir, 'iris.js'), 'utf8');
const list = await readFile(resolve(distDir, 'emoji.txt')).catch(() => undefined);
const fingerprint = list && createHash('sha256').update(list).digest('base64');
if (!fingerprint || !code.includes(`sha256-${fingerprint}`)) {
  console.error('\nFAIL: the emoji list is missing, or not the one the bundle asks for.');
  process.exit(1);
}
const others = (await readdir(distDir, { recursive: true })).filter(
  (file) => /\.(js|css)$/.test(file) && !targets.some((target) => target.file === file),
);
if (others.length > 0 || /\bimport\s*\(/.test(code)) {
  console.error(`\nFAIL: the bundle loads more than its two files. ${others.join(', ')}`);
  process.exit(1);
}
const listSize = fmt(gzipSync(list, { level: 9 }).byteLength);
console.log(`\nOK: under budget, and in two files. The emoji list is apart: ${listSize}.`);
