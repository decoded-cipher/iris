/**
 * Icon library sourced from Lucide (ISC). Each icon is a named import so the
 * bundler tree-shakes unused glyphs. We stringify nodes ourselves rather than
 * use Lucide's `createElement` to avoid pulling its DOM runtime into the bundle.
 */

import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold as BoldIcon,
  Check as CheckIcon,
  Circle as CircleIcon,
  X as CloseIcon,
  Crop as CropIcon,
  Droplet,
  Ellipsis,
  Eraser as EraserIcon,
  FileImage,
  Focus as FocusIcon,
  Grid3x3,
  Hand,
  Highlighter,
  History as HistoryIcon,
  Italic as ItalicIcon,
  Keyboard as KeyboardIcon,
  Minus,
  MousePointer2,
  PaintBucket,
  Pencil,
  Plus as PlusIcon,
  Redo2,
  RemoveFormatting,
  Ruler,
  Scaling,
  Search as SearchIcon,
  Settings as SettingsIcon,
  Slash,
  SlidersVertical,
  Smile as SmileIcon,
  Square,
  Strikethrough,
  Underline,
  Undo2,
} from 'lucide';

export type IconNode = ReadonlyArray<readonly [string, Record<string, string | number>]>;

// Our own drawings, on Lucide's 24px grid.
const SOLID = { fill: 'currentColor', stroke: 'none' };
const THREE_CIRCLES: IconNode = [
  ['circle', { cx: 12, cy: 8, r: 5.5 }],
  ['circle', { cx: 7.8, cy: 15.2, r: 5.5 }],
  ['circle', { cx: 16.2, cy: 15.2, r: 5.5 }],
];
const HATCH: IconNode = [['path', { d: 'M4 8l4-4M4 14L14 4M4 20L20 4M10 20L20 10M16 20l4-4' }]];
const NESTED_SQUARES: IconNode = [
  ['rect', { x: 3, y: 3, width: 18, height: 18, rx: 3.5 }],
  ['rect', { x: 7.5, y: 7.5, width: 9, height: 9, rx: 1 }],
];
const PEELING_CIRCLE: IconNode = [
  ['path', { d: 'M21 12a9 9 0 1 0-9 9l9-9Z' }],
  ['path', { d: 'M12 21v-3a6 6 0 0 1 6-6h3' }],
];
const TURNING_SQUARE: IconNode = [
  ['rect', { x: 3, y: 9, width: 13, height: 13, rx: 2, ...SOLID }],
  ['path', { d: 'M21 12V9a4 4 0 0 0-4-4h-5' }],
  ['path', { d: 'M14.5 1.5 11 5l3.5 3.5Z', ...SOLID }],
];
const STACKED_SQUARES: IconNode = [
  ['rect', { x: 2, y: 3, width: 12, height: 14, rx: 1.5, opacity: 0.35, ...SOLID }],
  ['rect', { x: 6, y: 7, width: 12, height: 14, rx: 1.5, opacity: 0.5, ...SOLID }],
  ['rect', { x: 10, y: 11, width: 12, height: 10, rx: 1.5, opacity: 0.8, ...SOLID }],
];
const SQUARE_IN_BORDER: IconNode = [
  ['rect', { x: 2, y: 2, width: 20, height: 20, rx: 2, opacity: 0.4, ...SOLID }],
  ['rect', { x: 6, y: 6, width: 12, height: 12, rx: 1, ...SOLID }],
];
const MIRROR_X: IconNode = [
  ['path', { d: 'M10.5 4v16H2Z', ...SOLID }],
  ['path', { d: 'M13.5 4v16H22Z', opacity: 0.5, ...SOLID }],
];
const MIRROR_Y: IconNode = [
  ['path', { d: 'M4 10.5h16V2Z', ...SOLID }],
  ['path', { d: 'M4 13.5h16V22Z', opacity: 0.5, ...SOLID }],
];
const FRAMED_LETTER: IconNode = [
  ...[
    [4, 4],
    [20, 4],
    [4, 20],
    [20, 20],
  ].map(([cx = 0, cy = 0]) => ['circle', { cx, cy, r: 1.8, ...SOLID }] as const),
  ['path', { d: 'm8 16.5 4-9 4 9M9.6 13.5h4.8' }],
];
const SOLID_SQUARE: IconNode = [['rect', { x: 4, y: 4, width: 16, height: 16, rx: 2.5, ...SOLID }]];
const SCRIBBLE: IconNode = [
  ['path', { d: 'M3 16C6 8 9 4 11 5s-4 11-2 12 5-7 7-6-1 6 0 7 3-1 5-3' }],
];
const SMALL_LETTER: IconNode = [['path', { d: 'M10 5v10.5a3.5 3.5 0 0 0 3.5 3.5H16M6 9.5h10' }]];
const CURVE: IconNode = [
  ['path', { d: 'M5.5 16C6.5 6 17.5 18 18.5 8' }],
  ['rect', { x: 2.5, y: 15.5, width: 6, height: 6, rx: 1, ...SOLID }],
  ['rect', { x: 15.5, y: 2.5, width: 6, height: 6, rx: 1, ...SOLID }],
];
const SOLID_ARROW: IconNode = [
  ['path', { d: 'M4 20 14 10' }],
  ['path', { d: 'M21 3 17.5 14.5 9.5 6.5Z', ...SOLID }],
];
const FORWARD: IconNode = [
  ['rect', { x: 3, y: 3, width: 12.5, height: 12.5, rx: 2, ...SOLID }],
  ['path', { d: 'M19 9.5a2 2 0 0 1 2 2V19a2 2 0 0 1-2 2h-7.5a2 2 0 0 1-2-2' }],
];
const COPY: IconNode = [
  ['path', { d: 'M4 14.5V6a2 2 0 0 1 2-2h8.5' }],
  [
    'path',
    {
      d: 'M9.5 8H19a2 2 0 0 1 2 2v9.5a2 2 0 0 1-2 2H9.5a2 2 0 0 1-2-2V10a2 2 0 0 1 2-2Zm3.75 3v2.75H10.5v2h2.75v2.75h2v-2.75H18v-2h-2.75V11Z',
      'fill-rule': 'evenodd',
      ...SOLID,
    },
  ],
];
const BIN: IconNode = [
  ['path', { d: 'M4 6h16M9 5.5V3h6v2.5' }],
  ['path', { d: 'M5.5 8.5h13l-.9 11a2 2 0 0 1-2 1.9H8.400a2 2 0 0 1-2-1.9Z', ...SOLID }],
];
const LOCK_BODY = ['rect', { x: 4, y: 11, width: 16, height: 10.5, rx: 2.5, ...SOLID }] as const;
const LOCK_CLOSED: IconNode = [LOCK_BODY, ['path', { d: 'M8 11V7.5a4 4 0 0 1 8 0V11' }]];
const LOCK_OPEN: IconNode = [LOCK_BODY, ['path', { d: 'M8 11V6.5a4 4 0 0 1 7.8-1.2' }]];
const TRIANGLE_DOWN: IconNode = [['path', { d: 'M2 2h20L12 22Z', ...SOLID }]];

const DEFAULT_SVG_ATTRS: Record<string, string | number> = {
  xmlns: 'http://www.w3.org/2000/svg',
  width: 16,
  height: 16,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  'stroke-width': 2,
  'stroke-linecap': 'round',
  'stroke-linejoin': 'round',
  'aria-hidden': 'true',
};

/** Stringify a Lucide icon node to inline SVG markup. */
export function iconHtml(node: IconNode, attrs: Record<string, string | number> = {}): string {
  const merged = { ...DEFAULT_SVG_ATTRS, ...attrs };
  const svgAttrs = Object.entries(merged)
    .map(([k, v]) => `${k}="${v}"`)
    .join(' ');
  const children = node
    .map(([tag, a]) => {
      const childAttrs = Object.entries(a)
        .map(([k, v]) => `${k}="${v}"`)
        .join(' ');
      return `<${tag} ${childAttrs} />`;
    })
    .join('');
  return `<svg ${svgAttrs}>${children}</svg>`;
}

export type IconName =
  | 'select'
  | 'text'
  | 'rect'
  | 'ellipse'
  | 'arrow'
  | 'line'
  | 'path'
  | 'eraser'
  | 'duplicate'
  | 'bringToFront'
  | 'position'
  | 'freehand'
  | 'highlight'
  | 'undo'
  | 'redo'
  | 'close'
  | 'delete'
  | 'check'
  | 'triangleDown'
  | 'lockClosed'
  | 'lockOpen'
  | 'plus'
  | 'flipHorizontal'
  | 'flipVertical'
  | 'settings'
  | 'keyboard'
  | 'bold'
  | 'italic'
  | 'underline'
  | 'strikethrough'
  | 'clearFormat'
  | 'fixedText'
  | 'alignLeft'
  | 'alignCenter'
  | 'alignRight'
  | 'emoji'
  | 'search'
  | 'picture'
  | 'crop'
  | 'filter'
  | 'finetune'
  | 'redact'
  | 'pixelate'
  | 'blur'
  | 'solid'
  | 'annotate'
  | 'fill'
  | 'frame'
  | 'sticker'
  | 'resize'
  | 'revert'
  | 'recenter'
  | 'minus'
  | 'more'
  | 'rotateLeft'
  | 'cropShape'
  | 'cropBoundary'
  | 'view';

// Every `as IconNode` below narrows Lucide's node type: its attribute values
// are typed `string | number | undefined`, but Lucide's icon data never holds
// an undefined attribute, so `iconHtml` never writes `attr="undefined"`.
function resolve(name: IconName): IconNode {
  switch (name) {
    case 'select':
      return MousePointer2 as IconNode;
    case 'text':
      return SMALL_LETTER;
    case 'rect':
      return Square as IconNode;
    case 'ellipse':
      return CircleIcon as IconNode;
    case 'arrow':
      return SOLID_ARROW;
    case 'line':
      return Slash as IconNode;
    case 'path':
      return CURVE;
    case 'eraser':
      return EraserIcon as IconNode;
    case 'duplicate':
      return COPY;
    case 'bringToFront':
      return FORWARD;
    case 'position':
      return Ruler as IconNode;
    case 'freehand':
      return SCRIBBLE;
    case 'highlight':
      return Highlighter as IconNode;
    case 'undo':
      return Undo2 as IconNode;
    case 'redo':
      return Redo2 as IconNode;
    case 'close':
      return CloseIcon as IconNode;
    case 'delete':
      return BIN;
    case 'check':
      return CheckIcon as IconNode;
    case 'triangleDown':
      return TRIANGLE_DOWN;
    case 'lockClosed':
      return LOCK_CLOSED;
    case 'lockOpen':
      return LOCK_OPEN;
    case 'plus':
      return PlusIcon as IconNode;
    case 'flipHorizontal':
      return MIRROR_X;
    case 'flipVertical':
      return MIRROR_Y;
    case 'settings':
      return SettingsIcon as IconNode;
    case 'keyboard':
      return KeyboardIcon as IconNode;
    case 'bold':
      return BoldIcon as IconNode;
    case 'italic':
      return ItalicIcon as IconNode;
    case 'underline':
      return Underline as IconNode;
    case 'strikethrough':
      return Strikethrough as IconNode;
    case 'clearFormat':
      return RemoveFormatting as IconNode;
    case 'fixedText':
      return FRAMED_LETTER;
    case 'alignLeft':
      return AlignLeft as IconNode;
    case 'alignCenter':
      return AlignCenter as IconNode;
    case 'alignRight':
      return AlignRight as IconNode;
    case 'emoji':
      return SmileIcon as IconNode;
    case 'search':
      return SearchIcon as IconNode;
    case 'picture':
      return FileImage as IconNode;
    case 'crop':
      return CropIcon as IconNode;
    case 'filter':
      return THREE_CIRCLES;
    case 'finetune':
      return SlidersVertical as IconNode;
    case 'redact':
      return HATCH;
    case 'pixelate':
      return Grid3x3 as IconNode;
    case 'blur':
      return Droplet as IconNode;
    case 'solid':
      return SOLID_SQUARE;
    case 'annotate':
      return Pencil as IconNode;
    case 'fill':
      return PaintBucket as IconNode;
    case 'frame':
      return NESTED_SQUARES;
    case 'sticker':
      return PEELING_CIRCLE;
    case 'resize':
      return Scaling as IconNode;
    case 'revert':
      return HistoryIcon as IconNode;
    case 'recenter':
      return FocusIcon as IconNode;
    case 'more':
      return Ellipsis as IconNode;
    case 'minus':
      return Minus as IconNode;
    case 'rotateLeft':
      return TURNING_SQUARE;
    case 'cropShape':
      return STACKED_SQUARES;
    case 'cropBoundary':
      return SQUARE_IN_BORDER;
    case 'view':
      return Hand as IconNode;
  }
}

/** An `<svg>` of the page's own, as large as ours would be in its place. */
export function sizedIcon(
  svg: string,
  { width = 16, height = 16 }: Record<string, string | number> = {},
): string {
  // Of an attribute that is there twice, browsers take the first.
  return svg
    .trim()
    .replace(/^<svg/i, `<svg width="${width}" height="${height}" aria-hidden="true"`);
}

/** Render an icon by name. */
export function icon(name: IconName, attrs?: Record<string, string | number>): string {
  return iconHtml(resolve(name), attrs);
}
