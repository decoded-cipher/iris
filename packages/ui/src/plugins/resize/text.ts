import { textGroup } from '../../kit.js';

export const RESIZE_TEXT = textGroup('resize', {
  size: 'Size',
  limit: 'Up to {max} pixels on each side',
  width: 'Width in pixels',
  widthShort: 'W',
  height: 'Height in pixels',
  heightShort: 'H',
  lock: 'Lock the shape',
  originalSize: 'Original size, {width} × {height} pixels',
  newSize: '{width} × {height} pixels, was {oldWidth} × {oldHeight}',
});
