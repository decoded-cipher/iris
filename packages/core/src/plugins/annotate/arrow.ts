import type { ArrowEnd, ArrowShape } from './state.js';

type Context = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/** Half the width of an end across the line. */
const halfWidthOf = (shape: ArrowShape): number => Math.max(shape.strokeWidth * 4, 18) / 2;

/** How far the shaft stops short of the tip. */
function shaftInset(end: ArrowEnd, headLength: number, halfWidth: number): number {
  if (end === 'arrow') return headLength * 0.6;
  const size = Math.min(halfWidth * 2, headLength);
  if (end === 'circle' || end === 'square') return size / 2;
  // Up to the line around a hollow end, so it stays empty inside.
  if (end === 'circle-outline' || end === 'square-outline') return size;
  return 0;
}

export function paintArrow(ctx: Context, shape: ArrowShape): void {
  const dx = shape.x2 - shape.x1;
  const dy = shape.y2 - shape.y1;
  const length = Math.sqrt(dx * dx + dy * dy);
  if (length < 0.5) return;

  const start = shape.startCap ?? 'none';
  const end = shape.endCap ?? 'arrow';
  const ux = dx / length;
  const uy = dy / length;
  // Floor on head size so thin strokes still get a readable head. With both
  // ends drawn, each gets less than half so they never overlap.
  const share = start !== 'none' && end !== 'none' ? 0.45 : 0.6;
  const headLength = Math.min(Math.max(shape.strokeWidth * 5, 28), length * share);
  const startInset = shaftInset(start, headLength, halfWidthOf(shape));
  const endInset = shaftInset(end, headLength, halfWidthOf(shape));

  ctx.save();
  ctx.strokeStyle = shape.color;
  ctx.fillStyle = shape.color;
  ctx.lineWidth = shape.strokeWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  ctx.beginPath();
  ctx.moveTo(shape.x1 + ux * startInset, shape.y1 + uy * startInset);
  ctx.lineTo(shape.x2 - ux * endInset, shape.y2 - uy * endInset);
  ctx.stroke();

  paintEnd(ctx, start, { x: shape.x1, y: shape.y1, ux: -ux, uy: -uy }, headLength, shape);
  paintEnd(ctx, end, { x: shape.x2, y: shape.y2, ux, uy }, headLength, shape);
  ctx.restore();
}

/** Draw one end at `tip`, whose unit vector points outwards along the shaft. */
function paintEnd(
  ctx: Context,
  end: ArrowEnd,
  tip: { x: number; y: number; ux: number; uy: number },
  headLength: number,
  shape: ArrowShape,
): void {
  if (end === 'none') return;
  const halfWidth = halfWidthOf(shape);
  const px = -tip.uy;
  const py = tip.ux;
  ctx.beginPath();
  if (end !== 'bar' && end !== 'arrow' && end !== 'arrow-outline') {
    const isHollow = end === 'circle-outline' || end === 'square-outline';
    // Centred half its size in, so the outer edge touches the endpoint.
    const outer = Math.min(halfWidth, headLength / 2);
    const cx = tip.x - tip.ux * outer;
    const cy = tip.y - tip.uy * outer;
    const radius = isHollow ? Math.max(outer - shape.strokeWidth / 2, 1) : outer;
    if (end === 'circle' || end === 'circle-outline') {
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    } else {
      const ax = tip.ux * radius;
      const ay = tip.uy * radius;
      const bx = px * radius;
      const by = py * radius;
      ctx.moveTo(cx + ax + bx, cy + ay + by);
      ctx.lineTo(cx + ax - bx, cy + ay - by);
      ctx.lineTo(cx - ax - bx, cy - ay - by);
      ctx.lineTo(cx - ax + bx, cy - ay + by);
      ctx.closePath();
    }
    if (isHollow) ctx.stroke();
    else ctx.fill();
    return;
  }
  if (end === 'bar') {
    ctx.moveTo(tip.x + px * halfWidth, tip.y + py * halfWidth);
    ctx.lineTo(tip.x - px * halfWidth, tip.y - py * halfWidth);
    ctx.stroke();
    return;
  }
  const baseX = tip.x - tip.ux * headLength;
  const baseY = tip.y - tip.uy * headLength;
  if (end === 'arrow-outline') {
    ctx.moveTo(baseX + px * halfWidth, baseY + py * halfWidth);
    ctx.lineTo(tip.x, tip.y);
    ctx.lineTo(baseX - px * halfWidth, baseY - py * halfWidth);
    ctx.stroke();
    return;
  }
  ctx.moveTo(tip.x, tip.y);
  ctx.lineTo(baseX + px * halfWidth, baseY + py * halfWidth);
  ctx.lineTo(baseX - px * halfWidth, baseY - py * halfWidth);
  ctx.closePath();
  ctx.fill();
}
