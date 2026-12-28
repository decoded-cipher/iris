/** The looks to try on the page, and the code that asks for them. */

import type { EditorPart, ExportOptions } from 'iris-editor';
import { TOOLS } from './content.js';

export interface Look {
  readonly theme: 'dark' | 'light';
  readonly corners: 'round' | 'square';
  readonly accent: string;
  /** The ids of the tools to show. */
  readonly tools: readonly string[];
  /** The parts that are left out. */
  readonly hide: readonly EditorPart[];
  /** What a photo is saved as, and whether the camera's details are left out. */
  readonly format: keyof typeof FORMATS;
  readonly strip: boolean;
}

/** Dark text reads on all of them, as on the editor's own yellow. */
export const ACCENTS = [
  { name: 'Yellow', color: '#ffd843' },
  { name: 'Coral', color: '#ff8a6e' },
  { name: 'Green', color: '#4ade80' },
  { name: 'Blue', color: '#7db0ff' },
  { name: 'Violet', color: '#b79bff' },
] as const;

export const FORMATS = {
  auto: 'Any format',
  'image/jpeg': 'Always JPEG',
  'image/png': 'Always PNG',
  'image/webp': 'Always WebP',
} as const;

export const FIRST_LOOK = {
  theme: 'light',
  corners: 'round',
  accent: ACCENTS[0].color,
  tools: TOOLS.map(({ id }) => id),
  hide: [],
  format: 'auto',
  strip: false,
} satisfies Look;

/** The colours and sizes of the editor that differ from its own. */
export function lookVariables({ corners, accent }: Look): Record<string, string> {
  return {
    ...(accent === FIRST_LOOK.accent ? {} : { '--iris-accent': accent }),
    ...(corners === 'round' ? {} : { '--iris-radius': '0px' }),
  };
}

export const WAYS = ['js', 'html', 'react'] as const;
export type Way = (typeof WAYS)[number];

/** What to pass as `tools`: nothing for all of them. */
export const lookTools = ({ tools }: Look): readonly string[] | undefined =>
  tools.length === TOOLS.length ? undefined : tools;

/** What to pass as `output`: only what the user no longer chooses. */
export function lookOutput({ format, strip }: Look): ExportOptions | undefined {
  if (format === 'auto' && !strip) return undefined;
  return {
    ...(format === 'auto' ? {} : { format }),
    ...(strip ? { stripMetadata: true } : {}),
  };
}

/** What a page writes to get this look. */
export function lookCode(look: Look, way: Way): string {
  const tools = lookTools(look);
  const list = (ids: readonly string[] = []): string =>
    ids.length < 4
      ? `['${ids.join("', '")}']`
      : `[${ids.map((id) => `\n    '${id}',`).join('')}\n  ]`;
  const hide = look.hide.length > 0 && look.hide;
  const theme = look.theme === 'dark' ? undefined : look.theme;
  const values = Object.entries(lookOutput(look) ?? {});
  const output =
    values.length > 0 &&
    `{ ${values.map(([key, value]) => `${key}: ${typeof value === 'string' ? `'${value}'` : value}`).join(', ')} }`;

  const code = {
    js: [
      "import { openEditor } from 'iris-editor';",
      "import 'iris-editor/styles.css';",
      '',
      'openEditor({',
      "  src: 'photo.jpg',",
      "  container: document.getElementById('editor'),",
      theme && `  theme: '${theme}',`,
      tools && `  tools: ${list(tools)},`,
      hide && `  hide: ${list(hide)},`,
      output && `  output: ${output},`,
      '});',
    ],
    html: [
      '<link rel="stylesheet" href="iris.css" />',
      '<script type="module" src="iris.js"></script>',
      '',
      '<iris-editor',
      '  src="photo.jpg"',
      theme && `  theme="${theme}"`,
      tools && `  tools="${tools.join(' ')}"`,
      hide && `  hide="${hide.join(' ')}"`,
      '  style="height: 640px"',
      '></iris-editor>',
      ...(output
        ? [
            '',
            '<script>',
            "  document.querySelector('iris-editor').options =",
            `    { output: ${output} };`,
            '</script>',
          ]
        : []),
    ],
    react: [
      "import { IrisEditor } from 'iris-editor/react';",
      "import 'iris-editor/styles.css';",
      '',
      '<IrisEditor',
      '  src="photo.jpg"',
      theme && `  theme="${theme}"`,
      tools && `  tools={${list(tools)}}`,
      hide && `  hide={${list(hide)}}`,
      output && `  output={${output}}`,
      '  style={{ height: 640 }}',
      '/>',
    ],
  }[way].filter((line) => typeof line === 'string');

  const variables = Object.entries(lookVariables(look));
  if (variables.length > 0) {
    code.push('', way === 'html' ? '<style>' : '/* in your CSS */', '.iris-editor {');
    code.push(...variables.map(([name, value]) => `  ${name}: ${value};`), '}');
    if (way === 'html') code.push('</style>');
  }
  return code.join('\n');
}
