/**
 * Bundled sticker artwork: the European Commission's icons for labelling
 * AI-generated and AI-modified content, "publicly available for everyone to
 * use freely, without the need for attribution"
 * (https://digital-strategy.ec.europa.eu/en/policies/eu-icons-labelling-ai-generated-content).
 * The viewBoxes are trimmed to the artwork; the paths are unchanged.
 */

import type { StickerAsset } from 'iris-editor-core';
import { fillIn } from '../../kit.js';
import aiBlack from './assets/eu/ai-black.svg?raw';
import aiBlack50 from './assets/eu/ai-black-50.svg?raw';
import aiGeneratedBlack from './assets/eu/ai-generated-black.svg?raw';
import aiGeneratedBlack50 from './assets/eu/ai-generated-black-50.svg?raw';
import aiGeneratedWhite from './assets/eu/ai-generated-white.svg?raw';
import aiGeneratedWhite50 from './assets/eu/ai-generated-white-50.svg?raw';
import aiModifiedBlack from './assets/eu/ai-modified-black.svg?raw';
import aiModifiedBlack50 from './assets/eu/ai-modified-black-50.svg?raw';
import aiModifiedWhite from './assets/eu/ai-modified-white.svg?raw';
import aiModifiedWhite50 from './assets/eu/ai-modified-white-50.svg?raw';
import aiWhite from './assets/eu/ai-white.svg?raw';
import aiWhite50 from './assets/eu/ai-white-50.svg?raw';
import type { STICKER_TEXT } from './text.js';

type Words = typeof STICKER_TEXT.english;

/** A sticker the panel can place: a `StickerAsset` with a stable id for the tile. */
export interface LibrarySticker extends StickerAsset {
  readonly id: string;
}

/** The four colourways the Commission publishes for each label. */
export type EuLabelVariant = 'black' | 'white' | 'black-50' | 'white-50';

export const EU_LABEL_VARIANTS: ReadonlyArray<{
  readonly id: EuLabelVariant;
  readonly name: keyof Words;
}> = [
  { id: 'black', name: 'black' },
  { id: 'white', name: 'white' },
  { id: 'black-50', name: 'halfBlack' },
  { id: 'white-50', name: 'halfWhite' },
];

const EU_LABEL_MARKUP: Readonly<
  Record<
    EuLabelVariant,
    { readonly ai: string; readonly generated: string; readonly modified: string }
  >
> = {
  black: { ai: aiBlack, generated: aiGeneratedBlack, modified: aiModifiedBlack },
  white: { ai: aiWhite, generated: aiGeneratedWhite, modified: aiModifiedWhite },
  'black-50': { ai: aiBlack50, generated: aiGeneratedBlack50, modified: aiModifiedBlack50 },
  'white-50': { ai: aiWhite50, generated: aiGeneratedWhite50, modified: aiModifiedWhite50 },
};

/** The three EU AI labels in one colourway. */
export function euLabelStickers(
  variant: EuLabelVariant,
  text: Words,
): ReadonlyArray<LibrarySticker> {
  const markup = EU_LABEL_MARKUP[variant];
  return [
    svgSticker(`eu-ai-${variant}`, text.ai, markup.ai),
    svgSticker(`eu-ai-generated-${variant}`, text.aiGenerated, markup.generated),
    svgSticker(`eu-ai-modified-${variant}`, text.aiModified, markup.modified),
  ];
}

/** The digits are drawn, so they look the same with any fonts. */
const MARKERS: ReadonlyArray<{
  readonly digit: string;
  readonly from: string;
  readonly to: string;
}> = [
  { digit: 'M26 26l8-7v28', from: '#e5405e', to: '#f59a56' },
  { digit: 'M24 26q1-7 8-7 8 0 8 7 0 5-6 10l-9 8.5h16', from: '#3a2f9e', to: '#e8556a' },
  {
    digit: 'M25 21.5q3-3 7-3 8 0 8 6.5 0 6.5-9 6.5 10 0 10 7t-9 7q-5 0-8-3',
    from: '#1fae6d',
    to: '#1756b5',
  },
];

/** Numbered dots, for pointing at things in order. */
export function markerStickers(text: Words): ReadonlyArray<LibrarySticker> {
  return MARKERS.map(({ digit, from, to }, index) => {
    const number = index + 1;
    const markup = `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><linearGradient id="g" x2="1" y2="1"><stop offset=".15" stop-color="${from}"/><stop offset=".85" stop-color="${to}"/></linearGradient><circle cx="32" cy="32" r="29" fill="url(#g)" stroke="#fff" stroke-width="4"/><path d="${digit}" fill="none" stroke="#fff" stroke-width="6.5" stroke-linejoin="round"/></svg>`;
    return svgSticker(`marker-${number}`, fillIn(text.marker, { number }), markup);
  });
}

/**
 * Wrap SVG markup as a sticker. Every bundled file carries explicit
 * `width`/`height` on its root (Firefox won't draw an SVG `<img>` to a canvas
 * without an intrinsic size); those set the aspect ratio.
 */
export function svgSticker(id: string, label: string, markup: string): LibrarySticker {
  const root = /<svg\b[^>]*>/.exec(markup)?.[0] ?? '';
  const width = Number(/\swidth="([\d.]+)"/.exec(root)?.[1] ?? 0);
  const height = Number(/\sheight="([\d.]+)"/.exec(root)?.[1] ?? 0);
  return {
    id,
    label,
    src: svgDataUrl(markup),
    width: width > 0 ? width : 1,
    height: height > 0 ? height : 1,
  };
}

/** SVG markup → `data:` URL. Percent-encoding beats base64 on size for SVG text. */
export function svgDataUrl(markup: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup.trim())}`;
}
