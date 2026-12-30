/* @vitest-environment node */
import { readFile } from 'node:fs/promises';
import { expect, it } from 'vitest';
import { findOwnNames, LIST } from './own-names.mjs';

it('shortens no name that something outside the editor sees', async () => {
  const names = (await readFile(LIST, 'utf8')).trim().split('\n');
  const allowed = new Set(await findOwnNames());
  // If one is here: it is now used by a page, in saved edits, or as text. Run own-names.mjs again.
  expect(names.filter((name) => !allowed.has(name))).toEqual([]);
  expect(names.length).toBeGreaterThan(100);
  // It reads the whole source.
}, 30_000);
