import { describe, expect, it } from 'vitest';
import { EU_LABEL_VARIANTS, type EuLabelVariant, euLabelStickers } from './assets.js';
import { STICKER_TEXT } from './text.js';

/** The markup of the three labels, as an `<img>` gets it. */
function drawings(variant: EuLabelVariant): string[] {
  return euLabelStickers(variant, STICKER_TEXT.english).map(({ src }) =>
    decodeURIComponent(src.slice(src.indexOf(',') + 1)),
  );
}

/** The style of the plate, which is under the letters. */
const plate = (svg: string): string => /\.cls-1 \{([^}]*)\}/.exec(svg)?.[1]?.trim() ?? '';
const letters = (svg: string): string => /\.cls-2 \{([^}]*)\}/.exec(svg)?.[1]?.trim() ?? '';

describe('the EU labels', () => {
  it.each([
    ['black', 'fill-rule: evenodd;', 'fill: #fff;'],
    ['white', 'fill-rule: evenodd; fill: #fff;', 'fill: #1d1d1b;'],
    ['black-50', 'fill-rule: evenodd; opacity: .5;', 'fill: #fff;'],
    ['white-50', 'fill-rule: evenodd; fill: #fff; opacity: .5;', 'fill: #1d1d1b;'],
  ] as const)('are drawn in %s', (variant, plateStyle, letterStyle) => {
    for (const svg of drawings(variant)) {
      expect(plate(svg).replace(/\s+/g, ' ')).toBe(plateStyle);
      expect(letters(svg)).toBe(letterStyle);
    }
  });

  it('are the same drawing in every colour', () => {
    const shapes = EU_LABEL_VARIANTS.map(({ id }) =>
      drawings(id).map((svg) => svg.replace(/<style>.*<\/style>/s, '')),
    );
    for (const variant of shapes) expect(variant).toEqual(shapes[0]);
    expect(new Set(shapes[0]).size).toBe(3);
  });
});
