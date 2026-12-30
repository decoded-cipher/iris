import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { onePixelCode } from './build/pixel-code.js';

const aliasToSource = {
  'iris-editor-core': resolve(__dirname, '../core/src/index.ts'),
  'iris-editor/element': resolve(__dirname, '../editor/src/element.ts'),
  'iris-editor/english': resolve(__dirname, '../editor/src/english.ts'),
  'iris-editor': resolve(__dirname, '../editor/src/index.ts'),
  'iris-editor-ui/styles.css': resolve(__dirname, '../ui/src/styles/index.css'),
  'iris-editor-ui/english': resolve(__dirname, '../ui/src/english.ts'),
  'iris-editor-ui': resolve(__dirname, '../ui/src/index.ts'),
};

/**
 * Ghost can only load the two files it was given, so nothing can be loaded later. As plain
 * imports, the parts that other pages load later take less room than as parts of one file.
 */
const importAtOnce: Plugin = {
  name: 'iris-import-at-once',
  enforce: 'pre',
  transform(code, id) {
    if (id.endsWith('/core/src/pipeline/later.ts')) {
      return {
        code: "export * from './saving.js';\nexport const prepareSaving = () => {};",
        map: null,
      };
    }
    if (!id.includes('/packages/ui/src/')) return undefined;
    const imports: string[] = [];
    const changed = code.replace(/await import\(('[^']+')\)/g, (_, path) => {
      imports.push(`import * as part${imports.length} from ${path};`);
      return `part${imports.length - 1}`;
    });
    return imports.length > 0
      ? { code: `${imports.join('\n')}\n${changed}`, map: null }
      : undefined;
  },
};

/** Made by `build/own-names.mjs`. A page never sees them, so they needn't be readable. */
const ownNames = readFileSync(resolve(__dirname, 'build/own-names.txt'), 'utf8').trim().split('\n');

const emojiList = readFileSync(resolve(__dirname, '../ui/src/plugins/sticker/emoji-list.txt'));
const { name, version } = JSON.parse(readFileSync(resolve(__dirname, 'package.json'), 'utf8'));
const emojiPlace = {
  online: `https://cdn.jsdelivr.net/npm/${name}@${version}/dist/emoji.txt`,
  integrity: `sha256-${createHash('sha256').update(emojiList).digest('base64')}`,
};

/** The emoji list as a file of its own, which `src/emoji-source.ts` downloads. */
const emojiApart: Plugin = {
  name: 'iris-emoji-apart',
  enforce: 'pre',
  resolveId(source, importer) {
    if (source !== './emoji-source.js' || !importer?.includes('/packages/ui/src/')) return;
    return resolve(__dirname, 'src/emoji-source.ts');
  },
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'emoji.txt', source: emojiList });
  },
};

// People upload the two files on their own.
const notice =
  '/*! Iris, MIT License. Notices: https://github.com/decoded-cipher/iris/blob/master/THIRD-PARTY-NOTICES.md */';

/** `postBanner` only reaches the JS. */
const noticeInCss: Plugin = {
  name: 'iris-notice-in-css',
  enforce: 'post',
  generateBundle: {
    order: 'post',
    handler(_options, bundle) {
      for (const file of Object.values(bundle)) {
        if (file.type === 'asset' && file.fileName.endsWith('.css')) {
          file.source = `${notice}\n${file.source}`;
        }
      }
    },
  },
};

export default defineConfig({
  plugins: [importAtOnce, onePixelCode(), emojiApart, noticeInCss],
  define: { EMOJI_LIST: JSON.stringify(emojiPlace) },
  resolve: {
    alias: aliasToSource,
  },
  build: {
    target: 'es2022',
    sourcemap: false,
    emptyOutDir: true,
    cssCodeSplit: false,
    minify: 'oxc',
    lib: {
      entry: resolve(__dirname, 'src/index.ts'),
      // ES module (not UMD): every host loads the bundle via dynamic `import()`
      // and reads `window.pintura` from the `installGlobal` side effect, so no
      // UMD global is needed.
      formats: ['es'],
      fileName: () => 'iris.js',
      cssFileName: 'iris',
    },
    // Vite 8 runs on Rolldown; use its native `rolldownOptions` rather than the
    // `rollupOptions` compatibility alias.
    rolldownOptions: {
      external: [],
      output: {
        // `build.minify` (above) minifies the CSS but, for an ES lib build in
        // this rolldown-vite, does NOT whitespace-minify the JS — the output is
        // only identifier-renamed, leaving ~100 KB of raw whitespace. The
        // Rolldown-native `output.minify` forces a full JS minify. Don't remove
        // it: the gzip diff is small but the raw/parse cost is not. As an object it does
        // only what is named here, so the first three have to be.
        minify: {
          compress: true,
          mangle: true,
          codegen: true,
          mangleProps: { include: new RegExp(`^(${ownNames.join('|')})$`) },
        },
        postBanner: notice,
        assetFileNames: '[name][extname]',
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: false,
    include: ['{src,build}/**/*.test.ts'],
  },
});
