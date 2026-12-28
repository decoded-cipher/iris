/** Longest side; it is shown faint and stretched, so it needs few pixels. */
const SIDE = 640;

/** A tiny copy of the picture that glows behind the controls on Crop. */
export function buildBackdrop(
  image: CanvasImageSource,
  width: number,
  height: number,
): HTMLCanvasElement {
  const scale = SIDE / Math.max(width, height);
  const canvas = document.createElement('canvas');
  canvas.className = 'iris-backdrop';
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  canvas.setAttribute('aria-hidden', 'true');
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  }
  return canvas;
}
