import type { EditorPart, SavedEdits } from 'iris-editor';
import type { IconName } from 'iris-editor-ui';

export interface Sample {
  readonly label: string;
  readonly photo: string;
  /** The size to ask for, and the part of it that is shown at first. */
  readonly size?: readonly [width: number, height: number];
  readonly crop?: SavedEdits['crop'];
  readonly fill?: SavedEdits['fill'];
}

export const SAMPLES = [
  {
    label: 'Boat on a lake',
    photo: 'photo-1501785888041-af3ef285b470',
    // Enough around the crop for the rest of the picture to run on behind the whole editor.
    size: [2160, 1440],
    crop: { x: 430, y: 452, width: 1200, height: 700 },
  },
  { label: 'Dog', photo: 'photo-1517849845537-4d257902454a', size: [1600, 1000] },
  { label: 'Balloons', photo: 'photo-1507608616759-54f48f0af0ee', size: [1600, 1000] },
  { label: 'See-through flower', photo: 'flower.png' },
] as const satisfies readonly Sample[];

/** The only sample a fill colour shows in. */
export const SEE_THROUGH: Sample = SAMPLES[3];

export function photoUrl({ photo, size }: Sample): string {
  if (!size) return new URL(photo, document.baseURI).href;
  return `https://images.unsplash.com/${photo}?w=${size[0]}&h=${size[1]}&fit=crop&q=80`;
}

export function thumbUrl(sample: Sample): string {
  return photoUrl(sample.size ? { ...sample, size: [84, 84] } : sample);
}

/** What was done to a sample before anyone touches it. */
export function firstEdits({ size, crop, fill }: Sample): SavedEdits | null {
  if (!size || !crop) return null;
  const picture = { width: size[0], height: size[1] };
  return { version: 1, picture, crop, ...(fill ? { fill } : {}) };
}

/** The editor made for one job: some of its tools, and a photo to try them on. */
export interface Setup {
  readonly name: string;
  readonly tools: readonly IconName[];
  readonly hide?: readonly EditorPart[];
  readonly sample: Sample;
}

export interface ToolTile {
  readonly id: IconName;
  readonly name: string;
  readonly text: string;
}

/** In the editor's own order. */
export const TOOLS: readonly ToolTile[] = [
  { id: 'crop', name: 'Crop', text: 'Pick a shape, straighten, rotate or flip.' },
  { id: 'finetune', name: 'Finetune', text: 'Adjust light, contrast and colour.' },
  { id: 'filter', name: 'Filter', text: 'Set the mood with thirteen looks.' },
  { id: 'annotate', name: 'Annotate', text: 'Draw, highlight, point and write.' },
  { id: 'sticker', name: 'Sticker', text: 'Add emoji, AI labels or your own images.' },
  { id: 'fill', name: 'Fill', text: 'Put a colour behind a see-through picture.' },
  { id: 'redact', name: 'Redact', text: 'Hide faces, names or numbers.' },
  { id: 'frame', name: 'Frame', text: 'Add one of nine borders, in any colour.' },
  { id: 'resize', name: 'Resize', text: 'Set an exact size, or scale by percent.' },
];

export const SETUPS: readonly Setup[] = [
  { name: 'Everything', tools: TOOLS.map(({ id }) => id), sample: SAMPLES[0] },
  {
    name: 'Profile picture',
    tools: ['crop', 'finetune', 'filter'],
    hide: ['cropShape'],
    sample: {
      ...SAMPLES[1],
      crop: { x: 310, y: 100, width: 900, height: 900, ratio: 1, round: true },
    },
  },
  {
    name: 'Add space',
    tools: ['crop', 'fill', 'frame', 'resize'],
    sample: {
      ...SAMPLES[0],
      crop: { x: -180, y: -180, width: 2520, height: 1800, room: true },
      fill: { color: '#ffd843' },
    },
  },
  { name: 'Mark up', tools: ['annotate', 'sticker', 'redact'], sample: SAMPLES[2] },
];
