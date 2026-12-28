import type { Size } from '../geometry/rect.js';

/** Keep only the largest ellipse of what is on the canvas; the corners become see-through. */
export function roundOff(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  { width, height }: Size,
): void {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'destination-in';
  ctx.fillStyle = '#000';
  ctx.beginPath();
  ctx.ellipse(width / 2, height / 2, width / 2, height / 2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
