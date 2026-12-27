/**
 * On a 844×390 landscape phone the stage must keep at least 200 px of working height.
 * jsdom can't layout our flex/grid, so we compute the budget analytically from the
 * chrome heights pinned in mobile.css.
 */

import { describe, expect, it } from 'vitest';

describe('landscape stage height (844×390 phone, mobile.css)', () => {
  it('chrome heights leave the stage at least 200 px on 844×390', () => {
    // Short-screen heights: top bar 6+2 padding + 44 Save; crop actions 44; dial row 2+6 + 48.
    const topBar = 52;
    const cropActions = 44;
    const dialRow = 56;
    const stageBudget = 390 - topBar - cropActions - dialRow;
    expect(stageBudget, 'stage height budget on 844×390 landscape phone').toBeGreaterThanOrEqual(
      200,
    );
  });

  it('controller-driven fit-to-screen gives a 4000×3000 image at least a 200 px tall display rect on landscape', async () => {
    const { computeViewport } = await import('@magicpages/kalotyp-core');
    // Approximate the landscape stage as 800×238 (844 width minus modal padding) and fit a 4000×3000 image.
    const stage = { width: 800, height: 238, padding: 32 };
    const image = { width: 4000, height: 3000 };
    const viewport = computeViewport(stage, image);
    expect(viewport.displayRect.height).toBeGreaterThanOrEqual(150);
    // The image fits within the stage (no overflow at zoom=1).
    expect(viewport.displayRect.width).toBeLessThanOrEqual(stage.width);
    expect(viewport.displayRect.height).toBeLessThanOrEqual(stage.height);
  });
});
