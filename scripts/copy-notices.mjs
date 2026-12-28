#!/usr/bin/env node
/** Runs in a package before it is packed: the licence and the notices must be in every copy. */
import { copyFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

for (const file of ['LICENSE', 'THIRD-PARTY-NOTICES.md']) {
  await copyFile(fileURLToPath(new URL(`../${file}`, import.meta.url)), file);
}
