import { resolve } from 'node:path';
import { defineConfig } from 'vite';

export default defineConfig(({ command }) => ({
  resolve: {
    // Tests run on the source; the build leaves both packages as imports.
    alias:
      command === 'build'
        ? {}
        : {
            'iris-editor-core': resolve(__dirname, '../core/src/index.ts'),
            'iris-editor-ui': resolve(__dirname, '../ui/src/index.ts'),
          },
  },
  build: {
    target: 'es2022',
    sourcemap: true,
    emptyOutDir: true,
    lib: {
      entry: {
        index: resolve(__dirname, 'src/index.ts'),
        element: resolve(__dirname, 'src/element.ts'),
        english: resolve(__dirname, 'src/english.ts'),
      },
      formats: ['es'],
    },
    rolldownOptions: {
      external: [/^iris-editor-(core|ui)/],
      output: { chunkFileNames: '[name].js' },
    },
  },
  test: {
    environment: 'jsdom',
    globals: false,
    include: ['src/**/*.test.ts'],
  },
}));
