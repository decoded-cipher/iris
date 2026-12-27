import type { ArrowEnd, ArrowShape } from './state.js';

type Context = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/** How far the shaft stops short of the tip, as a share of the end's length. */
const SHAFT_INSET: Record<ArrowEnd, number> = {
  none: 0,
  arrow: 0.6,
  'arrow-outline': 0,
  circle: 0.5,
  square: 0.5,
  bar: 0,
};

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
  const startInset = headLength * SHAFT_INSET[start];
  const endInset = headLength * SHAFT_INSET[end];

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
  const halfWidth = Math.max(shape.strokeWidth * 4, 18) / 2;
  const px = -tip.uy;
  const py = tip.ux;
  ctx.beginPath();
  if (end === 'circle' || end === 'square') {
    // Centred half its size in, so the outer edge touches the endpoint.
    const radius = Math.min(halfWidth, headLength / 2);
    const cx = tip.x - tip.ux * radius;
    const cy = tip.y - tip.uy * radius;
    if (end === 'circle') {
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
    ctx.fill();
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
