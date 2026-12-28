/** A picture's edits as plain data, to keep and open again. */

import { EditorError } from '../editor-error.js';
import type { Rect, Size } from '../geometry/rect.js';
import type { FillState } from '../plugins/fill/state.js';
import type { FinetuneState } from '../plugins/finetune/state.js';
import type { FlipState } from '../plugins/flip/state.js';
import { FRAME_PRESET_IDS, type FrameState } from '../plugins/frame/state.js';
import { REDACT_MODES, type RedactRegion } from '../plugins/redact/state.js';
import type { ResizeState } from '../plugins/resize/state.js';
import { FREE_ANGLE_MAX, FREE_ANGLE_MIN, type RotateState } from '../plugins/rotate/state.js';
import { plainCopy } from './plain.js';
import {
  between,
  flag,
  listOf,
  number,
  object,
  oneOf,
  optional,
  orNull,
  positive,
  type Read,
  recordOf,
} from './reader.js';
import { color, type SavedShape, shape } from './shape-fields.js';

export type { SavedShape };

/**
 * The newest version. Raise it when older editors can't read what is saved, and keep reading
 * the old ones. Edits get the lowest version that can hold them: 2 is only for `custom`.
 */
export const EDITS_VERSION = 2;

export interface SavedCrop extends Rect {
  /** Width divided by height, when the shape is held. */
  readonly ratio?: number;
  /** It may reach outside the picture. */
  readonly room?: boolean;
  /** Only a circle, or an ellipse in other shapes, is kept. */
  readonly round?: boolean;
}

export type SavedRegion = Omit<RedactRegion, 'id'>;

/**
 * Only the tools that were used are in it, by id, and never the picture itself. It is made of
 * plain values, so it can be kept as JSON.
 */
export interface SavedEdits {
  readonly version: 1 | 2;
  /** Size of the original picture. The edits fit no other size. */
  readonly picture: Size;
  readonly flip?: FlipState;
  readonly rotate?: RotateState;
  /** In pixels of the picture once it is flipped and turned. */
  readonly crop?: SavedCrop;
  readonly filter?: FinetuneState;
  readonly finetune?: FinetuneState;
  /** In pixels of the cropped picture. */
  readonly redact?: readonly SavedRegion[];
  readonly fill?: FillState;
  readonly frame?: FrameState;
  /** Drawings, texts and stickers, the lowest one first, in pixels of the framed picture. */
  readonly annotate?: readonly SavedShape[];
  /** The states of the page's own tools, by id. */
  readonly custom?: Readonly<Record<string, object>>;
  readonly resize?: ResizeState;
}

const tone = between(-100, 100);
const tones = object<FinetuneState>({
  brightness: tone,
  contrast: tone,
  saturation: tone,
  exposure: tone,
  temperature: tone,
  gamma: tone,
  clarity: tone,
  vignette: tone,
});
const percent = optional(between(0, 100));
const size = object<Size>({ width: positive, height: positive });

/** Only the page's tools themselves can tell whether their states are right. */
const customStates: Read<Readonly<Record<string, object>>> = (value, path) => {
  const states = plainCopy(recordOf(value, path), path);
  for (const [id, state] of Object.entries(states)) recordOf(state, `${path}.${id}`);
  return states as Readonly<Record<string, object>>;
};

const readFields = object<SavedEdits>({
  version: oneOf(1, EDITS_VERSION),
  picture: size,
  flip: optional(object<FlipState>({ horizontal: flag, vertical: flag })),
  rotate: optional(
    object<RotateState>({
      quarterTurns: oneOf(0, 1, 2, 3),
      freeAngle: between(FREE_ANGLE_MIN, FREE_ANGLE_MAX),
    }),
  ),
  crop: optional(
    object<SavedCrop>({
      x: number,
      y: number,
      width: positive,
      height: positive,
      ratio: optional(positive),
      room: optional(flag),
      round: optional(flag),
    }),
  ),
  filter: optional(tones),
  finetune: optional(tones),
  redact: optional(
    listOf(
      object<SavedRegion>({
        x: number,
        y: number,
        width: number,
        height: number,
        rotation: optional(number),
        mode: oneOf(...REDACT_MODES),
        color,
      }),
    ),
  ),
  fill: optional(object<FillState>({ color: orNull(color) })),
  frame: optional(
    object<FrameState>({
      presetId: oneOf(...FRAME_PRESET_IDS),
      color,
      size: percent,
      offset: percent,
      spacing: percent,
      radius: percent,
      amount: optional(between(1, 6)),
    }),
  ),
  annotate: optional(listOf(shape)),
  custom: optional(customStates),
  resize: optional(
    object<ResizeState>({
      scaleX: positive,
      scaleY: positive,
      lockAspect: flag,
      auto: optional(oneOf('width', 'height')),
    }),
  ),
});

/**
 * Checks edits that were kept somewhere, and gives back a clean copy. Throws when anything is
 * wrong: a part left out without a word could show what was meant to be hidden.
 */
export function readSavedEdits(value: unknown): SavedEdits {
  const { version } = recordOf(value, '');
  if (typeof version === 'number' && version > EDITS_VERSION) {
    throw new EditorError('editsNewer', 'These edits were saved by a newer version of the editor.');
  }
  return readFields(value, '');
}
