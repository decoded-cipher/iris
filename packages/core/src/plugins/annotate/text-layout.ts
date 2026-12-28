/**
 * Text measurement for the text annotation tool. Pure and framework-agnostic
 * so the live canvas preview, the bake, and the geometry (selection outline /
 * hit-test) all share one notion of a text shape's extent.
 *
 * Lines are split on explicit `\n`, and to fit `wrapWidth` when the shape has
 * one; otherwise the shape's width is its widest line. The line-measuring function
 * is injected so the same code works with real canvas metrics (browser
 * preview + bake) and with a heuristic estimate in headless/jsdom contexts
 * where `measureText` returns 0.
 */

import { cssFontString } from './fonts.js';
import { TEXT_LINE_HEIGHT, type TextShape } from './state.js';

export { TEXT_LINE_HEIGHT };

/** Measures the rendered width of a single line of text, in image-space px. */
export type MeasureLine = (line: string) => number;

/** Split text into rendered lines. Empty text yields one empty line (caret height). */
export function textLines(text: string): string[] {
  return text.length === 0 ? [''] : text.split('\n');
}

export interface TextLayout {
  readonly lines: string[];
  readonly width: number;
  readonly height: number;
}

/** Break `line` between words, and inside a word only when it is wider than `width` itself. */
function wrapLine(line: string, width: number, measure: MeasureLine): string[] {
  const lines: string[] = [];
  let current = '';
  for (const piece of line.split(/(?<=\s)/)) {
    if (current && measure((current + piece).trimEnd()) > width) {
      lines.push(current);
      current = '';
    }
    current += piece;
    while (measure(current.trimEnd()) > width && [...current].length > 1) {
      const letters = [...current];
      let fits = letters.length - 1;
      while (fits > 1 && measure(letters.slice(0, fits).join('')) > width) fits--;
      lines.push(letters.slice(0, fits).join(''));
      current = letters.slice(fits).join('');
    }
  }
  return [...lines, current];
}

/** Lines as drawn, and the space they take. */
export function layoutTextLines(shape: TextShape, measure: MeasureLine): TextLayout {
  const { wrapWidth, lineHeight = TEXT_LINE_HEIGHT } = shape;
  const written = textLines(shape.text);
  const lines =
    wrapWidth === undefined
      ? written
      : written.flatMap((line) => wrapLine(line, wrapWidth, measure));
  const height = lines.length * shape.fontSize * lineHeight;
  if (wrapWidth !== undefined) return { lines, width: wrapWidth, height };
  let width = 0;
  for (const line of lines) {
    const w = measure(line);
    if (w > width) width = w;
  }
  // A floor so an empty box still has a grabbable width.
  width = Math.max(width, shape.fontSize * 0.6);
  return {
    lines,
    width,
    height,
  };
}

/**
 * Heuristic line-width estimate for headless contexts where canvas
 * `measureText` returns 0. Assumes ~0.55em mean Latin glyph advance — close
 * enough for the selection outline; the real renderer measures at paint time.
 */
export function estimateLineWidth(line: string, fontSize: number): number {
  return line.length * fontSize * 0.55;
}

let measuringContext: OffscreenCanvasRenderingContext2D | null | undefined;

/** Rendered width of a line, or the estimate where there is no canvas (jsdom). */
export function measureTextLine(line: string, shape: TextShape): number {
  if (measuringContext === undefined) {
    measuringContext =
      typeof OffscreenCanvas === 'undefined' ? null : new OffscreenCanvas(1, 1).getContext('2d');
  }
  if (!measuringContext) return estimateLineWidth(line, shape.fontSize);
  measuringContext.font = cssFontString(shape);
  return measuringContext.measureText(line).width;
}

/**
 * Horizontal offset of a line within a left-origin text block, given the
 * block's width (widest line) and this line's width. `textAlign` justifies the
 * line *within* the block — it never moves the block's origin. Shared by the
 * canvas paint and (conceptually) the editor's CSS `text-align`, so both place
 * glyphs identically.
 */
export function lineOffset(
  blockWidth: number,
  lineWidth: number,
  align: 'left' | 'center' | 'right',
): number {
  switch (align) {
    case 'left':
      return 0;
    case 'center':
      return (blockWidth - lineWidth) / 2;
    case 'right':
      return blockWidth - lineWidth;
  }
}
