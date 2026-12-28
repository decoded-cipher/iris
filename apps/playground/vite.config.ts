import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import { FILES, pages } from './pages.js';

const packages = resolve(import.meta.dirname, '../../packages');

export default defineConfig({
  // A page that isn't there is an error, not the first page.
  appType: 'mpa',
  plugins: [pages()],
  // Relative, so the built page works from any folder of a site.
  base: './',
  resolve: {
    // The source, so that a change in the editor shows without a build.
    alias: {
      'iris-editor/styles.css': resolve(packages, 'ui/src/styles/index.css'),
      'iris-editor-core': resolve(packages, 'core/src/index.ts'),
      'iris-editor-ui': resolve(packages, 'ui/src/index.ts'),
      'iris-editor': resolve(packages, 'editor/src/index.ts'),
    },
  },
  build: {
    target: 'es2022',
    rolldownOptions: { input: FILES.map((file) => resolve(import.meta.dirname, file)) },
  },
  server: { port: 5173, open: true },
});
