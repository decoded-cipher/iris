// Builds the page in tests/fixtures/package-host from the built packages, in parts.
import { resolve } from 'node:path';
import { defineConfig } from 'vite';

export default defineConfig({
  root: resolve(import.meta.dirname, 'tests/fixtures/package-host'),
  logLevel: 'warn',
  build: {
    target: 'es2022',
    outDir: resolve(import.meta.dirname, 'dist/package-host'),
    emptyOutDir: true,
    // So a test can tell the parts apart.
    rolldownOptions: { output: { chunkFileNames: '[name]-[hash].js' } },
  },
});
