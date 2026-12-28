import { resolve } from 'node:path';
import { defineConfig } from 'vite';

export default defineConfig({
  resolve: {
    // Both are part of this package, for the tests as well as the build.
    alias: {
      'iris-editor-core': resolve(__dirname, '../core/src/index.ts'),
      'iris-editor-ui/english': resolve(__dirname, '../ui/src/english.ts'),
      'iris-editor-ui': resolve(__dirname, '../ui/src/index.ts'),
    },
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
        element: resolve(__dirname, 'src/element.ts'),
        react: resolve(__dirname, 'src/react.ts'),
        english: resolve(__dirname, 'src/english.ts'),
        styles: resolve(__dirname, '../ui/src/styles/index.css'),
      },
      formats: ['es'],
    },
    rolldownOptions: {
      external: [/^react($|\/)/],
      output: {
        // Vite minifies only the names in a library.
        minify: true,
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
});
