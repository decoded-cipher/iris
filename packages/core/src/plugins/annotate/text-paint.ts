import { cssFontString } from './fonts.js';
import { normalizeTextShape, TEXT_LINE_HEIGHT, type TextShape } from './state.js';
import { layoutTextLines, lineOffset } from './text-layout.js';

type Context = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/**
 * `x, y` is always the block's top-left: each line is placed within the block, so the
 * inline editor, which uses the same corner and CSS `text-align`, matches exactly.
 */
export function paintText(ctx: Context, textShape: TextShape): void {
  const shape = normalizeTextShape(textShape);
  const { fontSize, lineHeight = TEXT_LINE_HEIGHT, outline, shadow, backgroundColor } = shape;
  ctx.save();
  ctx.font = cssFontString(shape);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  const measure = (line: string): number => ctx.measureText(line).width;
  const { lines } = layoutTextLines(shape, measure);
  const wraps = shape.wrapWidth !== undefined;
  const widths = lines.map((line) => measure(wraps ? line.trimEnd() : line));
  const blockWidth = shape.wrapWidth ?? Math.max(0, ...widths);
  const step = fontSize * lineHeight;
  if (backgroundColor) {
    ctx.fillStyle = backgroundColor;
    ctx.fillRect(shape.x, shape.y, blockWidth, lines.length * step);
  }

  const outlined = outline !== undefined && outline.width > 0;
  const shadowed = shadow !== undefined && (shadow.x !== 0 || shadow.y !== 0 || shadow.blur > 0);
  if (shadowed) castShadow(ctx, shadow, fontSize);
  ctx.fillStyle = shape.color;
  if (outlined) {
    ctx.strokeStyle = outline.color;
    // Half of it is under the letters.
    ctx.lineWidth = outline.width * fontSize * 2;
    ctx.lineJoin = 'round';
  }
  // The CSS line box centres its text; keep to it so the caret lines up.
  const inset = ((lineHeight - TEXT_LINE_HEIGHT) * fontSize) / 2;
  const place = (draw: (line: string, x: number, y: number, width: number) => void): void => {
    lines.forEach((line, index) => {
      const width = widths[index] ?? 0;
      const x = shape.x + lineOffset(blockWidth, width, shape.textAlign);
      draw(line, x, shape.y + index * step + inset, width);
    });
  };
  if (outlined) {
    place((line, x, y) => ctx.strokeText(line, x, y));
    ctx.shadowColor = 'transparent';
  }
  place((line, x, y, width) => {
    ctx.fillText(line, x, y);
    const thickness = Math.max(1, fontSize * 0.07);
    if (shape.underline) ctx.fillRect(x, y + fontSize * 0.94, width, thickness);
    if (shape.strikethrough) ctx.fillRect(x, y + fontSize * 0.52, width, thickness);
  });
  ctx.restore();
}

/** Canvas shadows ignore the current scale and turn, so work them out here. */
function castShadow(
  ctx: Context,
  shadow: { x: number; y: number; blur: number; color: string },
  fontSize: number,
): void {
  const { a, b, c, d } = ctx.getTransform();
  const x = shadow.x * fontSize;
  const y = shadow.y * fontSize;
  ctx.shadowColor = shadow.color;
  ctx.shadowOffsetX = a * x + c * y;
  ctx.shadowOffsetY = b * x + d * y;
  ctx.shadowBlur = shadow.blur * fontSize * Math.hypot(a, b);
}
