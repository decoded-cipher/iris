/** The switches of the Customise panel, and the words for what they set. */

import type { EditorPart } from 'iris-editor';
import type { Switches } from './look.js';

type Group = keyof Switches;

/** A choice between values, or a tick for an option that is on or off. */
export type Switch = {
  [G in Group]: {
    [K in keyof Switches[G] & string]: Switches[G][K] extends boolean
      ? readonly [group: G, key: K, words: string]
      : readonly [
          group: G,
          key: K,
          words: string,
          values: Readonly<Record<Switches[G][K] & string, string>>,
        ];
  }[keyof Switches[G] & string];
}[Group];

export interface SwitchGroup {
  readonly title: string;
  /** Without this tool the switches do nothing. */
  readonly tool?: string;
  readonly parts: Partial<Record<EditorPart, string>>;
  readonly switches: readonly Switch[];
}

export const SWITCH_GROUPS: readonly SwitchGroup[] = [
  {
    title: 'Layout',
    parts: { topBar: 'Top bar', toolList: 'Tool list' },
    switches: [
      ['editor', 'upscale', 'Enlarge small photos'],
      ['editor', 'drop', 'Drop photos on it'],
      ['editor', 'paste', 'Paste photos'],
      [
        'layout',
        'direction',
        'Direction',
        {
          auto: 'Tools where they fit',
          horizontal: 'Tools in a column',
          vertical: 'Tools in a row',
        },
      ],
      [
        'layout',
        'toolColumn',
        'Tool column',
        { left: 'Column on the left', right: 'Column on the right' },
      ],
      ['layout', 'toolRow', 'Tool row', { bottom: 'Row at the bottom', top: 'Row at the top' }],
      ['layout', 'bar', 'Buttons', { top: 'Buttons at the top', bottom: 'Buttons at the bottom' }],
      ['layout', 'controls', 'Controls', { bottom: 'Controls below', top: 'Controls above' }],
      [
        'layout',
        'controlTabs',
        'Tabs',
        { below: 'Tabs under controls', above: 'Tabs over controls' },
      ],
      [
        'editor',
        'animations',
        'Animations',
        { auto: 'Animations by system', always: 'Always animated', never: 'No animations' },
      ],
    ],
  },
  {
    title: 'Crop',
    tool: 'crop',
    parts: {
      cropShape: 'Crop shape',
      cropHandles: 'Corner handles',
      rotation: 'Rotation',
      scale: 'Scale',
      flipVertical: 'Flip vertical',
    },
    switches: [
      ['crop', 'size', 'Size of the crop'],
      ['crop', 'boundary', 'Boundary button'],
      ['crop', 'autoCenter', 'Centre after a drag'],
      ['crop', 'drag', 'Drag', { picture: 'Drag the photo', frame: 'Drag the frame' }],
      [
        'crop',
        'corners',
        'Crop corners',
        { circle: 'Round handles', hook: 'Hook handles', invisible: 'Invisible handles' },
      ],
    ],
  },
  {
    title: 'Annotate',
    tool: 'annotate',
    parts: { select: 'Select tool' },
    switches: [
      ['annotate', 'viewTool', 'View tool'],
      ['annotate', 'addOnSelect', 'Add shapes at once'],
      ['annotate', 'clickToAddText', 'Click to add text'],
      ['annotate', 'snap', 'Snap lines'],
    ],
  },
  { title: 'Sticker', tool: 'sticker', parts: { upload: 'Your own images' }, switches: [] },
];
