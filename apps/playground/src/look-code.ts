/** What a page writes to get a look. */

import { type Look, lookOptions, lookVariables } from './look.js';

export const WAYS = ['js', 'html', 'react'] as const;
export type Way = (typeof WAYS)[number];

export function lookCode(look: Look, way: Way): string {
  const options = Object.entries(lookOptions(look));
  const code = {
    js: () => [
      "import { openEditor } from 'iris-editor';",
      "import 'iris-editor/styles.css';",
      '',
      'openEditor({',
      "  src: 'photo.jpg',",
      "  container: document.getElementById('editor'),",
      ...options.map(([name, value]) => `  ${name}: ${written(value, '  ')},`),
      '});',
    ],
    html: () => htmlCode(options),
    react: () => [
      "import { IrisEditor } from 'iris-editor/react';",
      "import 'iris-editor/styles.css';",
      '',
      '<IrisEditor',
      '  src="photo.jpg"',
      ...options.map(([name, value]) => {
        if (value === true) return `  ${name}`;
        return `  ${name}=${typeof value === 'string' ? `"${value}"` : `{${written(value, '  ')}}`}`;
      }),
      '  style={{ height: 640 }}',
      '/>',
    ],
  }[way]();

  const variables = Object.entries(lookVariables(look));
  if (variables.length > 0) {
    code.push('', way === 'html' ? '<style>' : '/* in your CSS */', '.iris-editor {');
    code.push(...variables.map(([name, value]) => `  ${name}: ${value};`), '}');
    if (way === 'html') code.push('</style>');
  }
  return code.join('\n');
}

type Options = ReadonlyArray<readonly [name: string, value: unknown]>;

/** Options that fit in an attribute, as they are written there. */
const ATTRIBUTES: Readonly<Record<string, (value: unknown) => string>> = {
  theme: (value) => `="${value}"`,
  tools: (value) => `="${(value as string[]).join(' ')}"`,
  hide: (value) => `="${(value as string[]).join(' ')}"`,
  drop: () => '',
  paste: () => '',
};

function htmlCode(options: Options): string[] {
  const attributes = options.filter(([name]) => name in ATTRIBUTES);
  const rest = options.filter(([name]) => !(name in ATTRIBUTES));
  return [
    '<link rel="stylesheet" href="iris.css" />',
    '<script type="module" src="iris.js"></script>',
    '',
    '<iris-editor',
    '  src="photo.jpg"',
    ...attributes.map(([name, value]) => `  ${name}${ATTRIBUTES[name]?.(value)}`),
    '  style="height: 640px"',
    '></iris-editor>',
    ...(rest.length > 0
      ? [
          '',
          '<script>',
          "  document.querySelector('iris-editor').options = {",
          ...rest.map(([name, value]) => `    ${name}: ${written(value, '    ')},`),
          '  };',
          '</script>',
        ]
      : []),
  ];
}

/** A value as it is written in code, on more lines when it is too long for one. */
function written(value: unknown, indent: string): string {
  if (typeof value === 'string') return `'${value}'`;
  if (typeof value !== 'object' || value === null) return String(value);
  const isList = Array.isArray(value);
  const parts = Object.entries(value).map(([key, part]) =>
    isList ? written(part, '') : `${key}: ${written(part, '')}`,
  );
  const line = isList ? `[${parts.join(', ')}]` : `{ ${parts.join(', ')} }`;
  if (line.length <= 36) return line;
  const rows = parts.map((part) => `\n${indent}  ${part},`).join('');
  return isList ? `[${rows}\n${indent}]` : `{${rows}\n${indent}}`;
}
