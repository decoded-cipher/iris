import { describe, expect, it } from 'vitest';
import type { SourceImage } from '../utility.js';
import { bakeFill } from './bake.js';
import { initialFillState, isFillNoOp } from './state.js';

// Pixels are covered by the Playwright suite.
describe('fill', () => {
  it('starts without a colour and leaves the picture alone', async () => {
    const source = { bitmap: {}, width: 20, height: 10, mimeType: 'image/png' } as SourceImage;
    expect(isFillNoOp(initialFillState())).toBe(true);
    expect(await bakeFill(initialFillState(), source)).toBe(source);
  });

  it('counts any colour as an edit, black too', () => {
    expect(isFillNoOp({ color: '#000000' })).toBe(false);
  });
});
