/** The small drawing on a frame's button. */

import { type FramePresetId, frameSettingsOf, isFrameNoOp } from 'iris-editor-core';

const WIDTH = 54;
const HEIGHT = 70;
/** Drawn bolder than the frame itself, which would hardly show at this size. */
const EDGE = 3;
const INSET = 6;

/** Whether the frame covers the edge of the picture; the others get a dashed outline. */
export function coversEdge(id: FramePresetId): boolean {
  return id === 'solidSharp' || id === 'solidRound' || id === 'polaroid';
}

export function frameThumb(id: FramePresetId): string {
  if (isFrameNoOp({ presetId: id, color: '' })) return '';
  return `<svg viewBox="0 0 ${WIDTH} ${HEIGHT}" fill="none" stroke="currentColor" aria-hidden="true">${drawing(id)}</svg>`;
}

function drawing(id: FramePresetId): string {
  const right = WIDTH - INSET;
  const bottom = HEIGHT - INSET;
  switch (id) {
    case 'solidSharp':
      return ring(EDGE, 0);
    case 'solidRound':
      return ring(EDGE, 5);
    case 'polaroid':
      return ring(12, 0);
    case 'zebra': {
      const { amount } = frameSettingsOf({ presetId: id, color: '' });
      return Array.from({ length: amount }, (_, line) => box(INSET + line * 2.5)).join('');
    }
    case 'lumber':
      return sides(0);
    case 'inset':
      return sides(10);
    case 'plus':
      return sides(3);
    case 'hook':
      return `<path d="M16 ${INSET}H${INSET}V16M${WIDTH - 16} ${INSET}H${right}V16M16 ${bottom}H${INSET}V${HEIGHT - 16}M${WIDTH - 16} ${bottom}H${right}V${HEIGHT - 16}"/>`;
    default:
      return box(INSET);
  }
}

/** A filled border with a wider bottom side, or as wide as the others. */
function ring(bottom: number, corner: number): string {
  const inner = { w: WIDTH - EDGE * 2, h: HEIGHT - EDGE - bottom };
  const c = corner ? `a${corner} ${corner} 0 0 1` : '';
  const hole = c
    ? `M${EDGE + corner} ${EDGE}h${inner.w - corner * 2}${c} ${corner} ${corner}v${inner.h - corner * 2}${c} ${-corner} ${corner}h${corner * 2 - inner.w}${c} ${-corner} ${-corner}v${corner * 2 - inner.h}${c} ${corner} ${-corner}Z`
    : `M${EDGE} ${EDGE}h${inner.w}v${inner.h}h${-inner.w}Z`;
  return `<path fill="currentColor" stroke="none" fill-rule="evenodd" d="M0 0h${WIDTH}v${HEIGHT}H0Z${hole}"/>`;
}

function box(inset: number): string {
  return `<rect x="${inset}" y="${inset}" width="${WIDTH - inset * 2}" height="${HEIGHT - inset * 2}"/>`;
}

function sides(start: number): string {
  const right = WIDTH - INSET;
  const bottom = HEIGHT - INSET;
  const across = `H${WIDTH - start}`;
  const down = `V${HEIGHT - start}`;
  return `<path d="M${start} ${INSET}${across}M${start} ${bottom}${across}M${INSET} ${start}${down}M${right} ${start}${down}"/>`;
}
