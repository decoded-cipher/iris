import { describe, expect, it } from 'vitest';
import { readChoices } from './choices.js';
import { buildShellDom } from './dom/build-shell-dom.js';
import { createKit } from './kit.js';

describe('readChoices', () => {
  it('fills in what the page left out, or gave as undefined', () => {
    const { layout, crop, annotate, animations, upscale } = readChoices({
      layout: { bar: 'bottom', controls: undefined },
      crop: { size: true },
    });
    expect(layout).toMatchObject({ bar: 'bottom', controls: 'bottom', toolColumn: 'left' });
    expect(crop).toEqual({
      drag: 'picture',
      corners: 'circle',
      size: true,
      boundary: false,
      autoCenter: false,
    });
    expect(annotate.clickToAddText).toBe(true);
    expect([animations, upscale]).toEqual(['auto', true]);
  });

  it('puts the parts in the order they are seen in, which Tab goes by', () => {
    const kit = createKit({ layout: { bar: 'bottom', controls: 'top' } });
    const { root, main } = buildShellDom({ kit });
    const names = (parent: Element): string[] =>
      Array.from(parent.children).map((part) => part.classList[0] ?? '');
    expect(names(root)).toEqual(['iris-nav-tools', 'iris-main', 'iris-top-bar']);
    expect(names(main)).toEqual(['iris-util-toolbar', 'iris-util-main', 'iris-stage']);
  });
});
