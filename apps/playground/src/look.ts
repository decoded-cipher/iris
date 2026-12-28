/** The looks to try on the page. */

import type {
  AnnotateOptions,
  CropOptions,
  EditorOptions,
  EditorPart,
  ExportOptions,
  LayoutOptions,
} from 'iris-editor';
import { TOOLS } from './content.js';

/** The options that need no more than a switch, by the group they are in. */
export interface Switches {
  readonly layout: Filled<LayoutOptions>;
  readonly crop: Filled<CropOptions>;
  readonly annotate: Filled<AnnotateOptions>;
  readonly editor: Filled<Pick<EditorOptions, 'animations' | 'upscale' | 'drop' | 'paste'>>;
}

type Filled<T> = { readonly [K in keyof T]-?: Exclude<T[K], undefined> };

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
  readonly switches: Switches;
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

/** What the editor does when it isn't told. */
const DEFAULTS: Switches = {
  layout: {
    direction: 'auto',
    bar: 'top',
    toolColumn: 'left',
    toolRow: 'bottom',
    controls: 'bottom',
    controlTabs: 'below',
  },
  crop: { drag: 'picture', corners: 'circle', size: false, boundary: false, autoCenter: false },
  annotate: { addOnSelect: false, viewTool: false, clickToAddText: true, snap: false },
  editor: { animations: 'auto', upscale: true, drop: false, paste: false },
};

/** The editor as it is without any options. */
export const PLAIN_LOOK = {
  theme: 'dark',
  corners: 'round',
  accent: ACCENTS[0].color,
  tools: TOOLS.map(({ id }) => id),
  hide: [],
  format: 'auto',
  strip: false,
  switches: DEFAULTS,
} satisfies Look;

export const FIRST_LOOK = {
  ...PLAIN_LOOK,
  theme: 'light',
  switches: { ...DEFAULTS, editor: { ...DEFAULTS.editor, drop: true, paste: true } },
} satisfies Look;

/** The colours and sizes of the editor that differ from its own. */
export function lookVariables({ corners, accent }: Look): Record<string, string> {
  return {
    ...(accent === PLAIN_LOOK.accent ? {} : { '--iris-accent': accent }),
    ...(corners === 'round' ? {} : { '--iris-radius': '0px' }),
  };
}

/** The options for a look, without those that say what the editor does anyway. */
export function lookOptions({
  theme,
  tools,
  hide,
  format,
  strip,
  switches,
}: Look): Partial<EditorOptions> {
  const output: ExportOptions = {
    ...(format === 'auto' ? {} : { format }),
    ...(strip ? { stripMetadata: true } : {}),
  };
  const { editor, ...groups } = switches;
  const given = {
    theme: theme === 'dark' ? undefined : theme,
    tools: tools.length === TOOLS.length ? undefined : tools,
    hide,
    output,
    layout: differing(groups.layout, DEFAULTS.layout),
    crop: differing(groups.crop, DEFAULTS.crop),
    annotate: differing(groups.annotate, DEFAULTS.annotate),
    ...differing(editor, DEFAULTS.editor),
  };
  return Object.fromEntries(Object.entries(given).filter(([, value]) => !isEmpty(value)));
}

function differing<T extends object>(values: T, defaults: T): Partial<T> {
  const rows = Object.entries(values).filter(([key, value]) => defaults[key as keyof T] !== value);
  return Object.fromEntries(rows) as Partial<T>;
}

const isEmpty = (value: unknown): boolean =>
  value === undefined || (typeof value === 'object' && Object.keys(value ?? {}).length === 0);
