import { resolve } from 'node:path';
import { build, type Plugin, type Rolldown } from 'vite';

const core = resolve(import.meta.dirname, '../../core/src');
const MATH = `${core}/plugins/finetune/math.ts`;
const JOBS = `${core}/workers/pixel-jobs.ts`;
/** What the rest of the editor uses of the two files. */
const USED = {
  [MATH]: ['applyFinetuneToImageData', 'boxBlur', 'clarityRadius'],
  [JOBS]: ['doPixelJob'],
};
const names = Object.values(USED).flat();

/** Vite makes a path of it, though there is no such file. */
const ENTRY = 'iris-pixels-entry.js';
const PIXELS = '\0iris-pixels';
const WORKER = '\0iris-pixels-worker';

/** Everything the work on pixels needs, as the body of one function. */
async function bundlePixelCode(): Promise<{ readonly body: string; readonly files: string[] }> {
  const imports = Object.entries(USED).map(([file, used]) => `import { ${used} } from '${file}';`);
  const entry = [
    ...imports,
    `import { answerJobs } from '${JOBS}';`,
    'if (isThread) answerJobs();',
    `result = { ${names} };`,
  ].join('\n');
  const [{ output }] = (await build({
    configFile: false,
    logLevel: 'warn',
    plugins: [
      {
        name: 'iris-pixels-entry',
        resolveId: (id) => (id.endsWith(ENTRY) ? ENTRY : undefined),
        load: (id) => (id === ENTRY ? entry : undefined),
      },
    ],
    build: {
      write: false,
      minify: false,
      target: 'es2022',
      lib: { entry: ENTRY, formats: ['es'], fileName: 'pixels' },
    },
  })) as [Rolldown.RolldownOutput];
  const [chunk] = output;
  if (/^\s*(import|export)\b/m.test(chunk.code)) throw new Error('The pixel code isn’t whole.');
  return { body: chunk.code, files: chunk.moduleIds.filter((id) => id !== ENTRY) };
}

/**
 * One copy of the code for the work on pixels. A background thread gets its code as text, since
 * Ghost can't load another file, and the page needs the same code. Usually that is two copies. Here
 * it is one function, which the page calls and whose own text the thread gets.
 */
export function onePixelCode(): Plugin {
  return {
    name: 'iris-one-pixel-code',
    apply: 'build',
    enforce: 'pre',
    resolveId(source) {
      if (source === PIXELS) return PIXELS;
      return source === './pixel-worker.js?worker&inline' ? WORKER : undefined;
    },
    async load(id) {
      const used = USED[id];
      if (used) return `import { kit } from '${PIXELS}';\nexport const { ${used} } = kit;`;
      if (id === PIXELS) {
        const { body, files } = await bundlePixelCode();
        for (const file of files) this.addWatchFile(file);
        // Nothing outside the function may be used in it: a thread has nothing else.
        return `export function pixels(isThread) {\nlet result;\n${body}\nreturn result;\n}\nexport const kit = pixels();`;
      }
      if (id === WORKER) {
        return `import { pixels } from '${PIXELS}';
export default class {
  constructor() {
    // The thread takes the address back itself, once it has read the code.
    const code = \`"use strict";URL.revokeObjectURL(location.href);(\${pixels})(1)\`;
    return new Worker(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
  }
}`;
      }
      return undefined;
    },
  };
}
