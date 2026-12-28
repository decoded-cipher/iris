import type { ArrowEnd } from 'iris-editor-core';
import type { DropdownItem } from '../../dom/dropdown.js';
import { type IconNode, iconHtml } from '../../icons.js';

const ENDS: ReadonlyArray<{ readonly value: ArrowEnd; readonly label: string }> = [
  { value: 'none', label: 'None' },
  { value: 'bar', label: 'Bar' },
  { value: 'arrow-outline', label: 'Arrow' },
  { value: 'arrow', label: 'Arrow solid' },
  { value: 'circle-outline', label: 'Circle' },
  { value: 'circle', label: 'Circle solid' },
  { value: 'square-outline', label: 'Square' },
  { value: 'square', label: 'Square solid' },
];

/** The ends a line can have, each with a picture of it pointing the right way. */
export function lineEnds(side: 'start' | 'end'): ReadonlyArray<DropdownItem<ArrowEnd>> {
  return ENDS.map(({ value, label }) => ({
    value,
    label,
    icon: iconHtml(drawing(value, side), { width: 18, height: 18, 'stroke-width': 2.2 }),
  }));
}

/** On the icons' 24px grid. */
function drawing(end: ArrowEnd, side: 'start' | 'end'): IconNode {
  const x = (fromTail: number): number => (side === 'end' ? fromTail : 24 - fromTail);
  const line = (to: number) => ['path', { d: `M${x(2)} 12H${x(to)}` }] as const;
  const solid = { fill: 'currentColor' };
  switch (end) {
    case 'none':
      return [line(15)];
    case 'bar':
      return [line(20), ['path', { d: `M${x(20)} 6v12` }]];
    case 'arrow-outline':
      return [line(21), ['path', { d: `M${x(14)} 5L${x(21)} 12L${x(14)} 19` }]];
    case 'arrow':
      return [line(13), ['path', { d: `M${x(13)} 5.5L${x(21)} 12L${x(13)} 18.5Z`, ...solid }]];
    case 'circle-outline':
    case 'circle':
      return [
        line(11),
        ['circle', { cx: x(16.5), cy: 12, r: 5.5, ...(end === 'circle' ? solid : {}) }],
      ];
    case 'square-outline':
    case 'square': {
      const rect = { x: x(16.5) - 5.5, y: 6.5, width: 11, height: 11 };
      return [line(11), ['rect', { ...rect, ...(end === 'square' ? solid : {}) }]];
    }
  }
}
