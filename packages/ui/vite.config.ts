import { resolve } from 'node:path';
import { defineConfig } from 'vite';

export default defineConfig(({ command }) => ({
  resolve: {
    // Tests run on the source. The build leaves the engine as an import: with two copies of it
    // on a page, a sticker one of them has loaded would be missing in the other.
    alias:
      command === 'build' ? {} : { 'iris-editor-core': resolve(__dirname, '../core/src/index.ts') },
  },
  build: {
    target: 'es2022',
    sourcemap: false,
    emptyOutDir: true,
    // Needed for a stylesheet as an entry.
    cssCodeSplit: true,
    lib: {
      entry: {
        index: resolve(__dirname, 'src/index.ts'),
        // On its own, as the editor itself needs only the words of the tools in use.
        english: resolve(__dirname, 'src/english.ts'),
        // On its own: an import of it would end up in the types, which don't have the file.
        styles: resolve(__dirname, 'src/styles/index.css'),
      },
      formats: ['es'],
    },
    rolldownOptions: {
      external: ['iris-editor-core'],
      output: {
        // The parts that are loaded later, named after their tool.
        chunkFileNames: ({ name, facadeModuleId }) =>
          `${facadeModuleId?.match(/plugins\/(\w+)\/mount/)?.[1] ?? name}.js`,
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: false,
    include: ['src/**/*.test.ts'],
  },
}));
