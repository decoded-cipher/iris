import { describe, expect, it } from 'vitest';
import { ENGLISH } from './english.js';
import { createKit, fillIn, textGroup } from './kit.js';

const GROUP = textGroup('greetings', { hello: 'Hello', bye: 'Bye' });

describe('createKit', () => {
  it('uses the page’s words, and English for the rest', () => {
    const kit = createKit({ text: { greetings: { hello: 'Hola' } } });
    expect(kit.text(GROUP)).toEqual({ hello: 'Hola', bye: 'Bye' });
  });

  it('leaves out what is no word of ours', () => {
    const kit = createKit({ text: { greetings: { hello: undefined, bye: 7, other: 'x' } } });
    expect(kit.text(GROUP)).toEqual({ hello: 'Hello', bye: 'Bye' });
  });

  it('keeps two editors apart', () => {
    const one = createKit({ text: { greetings: { hello: 'Hola' } } });
    const other = createKit();
    expect(one.text(GROUP).hello).toBe('Hola');
    expect(other.text(GROUP).hello).toBe('Hello');
  });

  it('shows the page’s icon at the size ours has', () => {
    const kit = createKit({ icons: { undo: '<svg width="99" viewBox="0 0 4 4"></svg>' } });
    const host = document.createElement('div');
    host.innerHTML = kit.icon('undo', { width: 12, height: 12 });
    const svg = host.querySelector('svg');
    expect(svg?.getAttribute('width')).toBe('12');
    expect(svg?.getAttribute('height')).toBe('12');
    expect(svg?.getAttribute('viewBox')).toBe('0 0 4 4');
    expect(svg?.getAttribute('aria-hidden')).toBe('true');
    expect(kit.icon('redo')).toContain('<svg');
  });
});

describe('hides', () => {
  it('knows what the page leaves out', () => {
    const kit = createKit({ hide: ['scale'] });
    expect([kit.hides('scale'), kit.hides('rotation')]).toEqual([true, false]);
    expect(createKit().hides('scale')).toBe(false);
  });
});

describe('fillIn', () => {
  it('puts values in their places', () => {
    expect(fillIn('{a} of {b}', { a: 1, b: '$&' })).toBe('1 of $&');
  });

  it('leaves a place without a value as it is', () => {
    expect(fillIn('{a} {c}', { a: 1 })).toBe('1 {c}');
  });
});

describe('ENGLISH', () => {
  it('can’t be changed for the other editors', () => {
    expect(() => Object.assign(ENGLISH.tools, { crop: 'Mine' })).toThrow(TypeError);
  });

  it('has no empty words', () => {
    for (const words of Object.values(ENGLISH)) {
      for (const [key, word] of Object.entries(words)) expect(word, key).toMatch(/\S/);
    }
  });
});
