import { describe, expect, it } from 'vitest';
import { isSamePlain, plainCopy } from './plain.js';

describe('plainCopy', () => {
  it('copies all the way down, and nothing in the copy can be changed', () => {
    const state = { text: 'a', at: [{ x: 1 }], none: null, on: false };
    const copy = plainCopy(state);
    expect(copy).toEqual(state);
    expect(copy.at[0]).not.toBe(state.at[0]);
    expect(() => {
      (copy.at as { x: number }[])[0] = { x: 2 };
    }).toThrow(TypeError);
  });

  it('leaves out a field without a value, as JSON does', () => {
    expect(Object.keys(plainCopy({ a: 1, b: undefined }))).toEqual(['a']);
  });

  it.each([
    [{ when: new Date() }, 'state.when'],
    [{ list: [1, undefined] }, 'state.list[1]'],
    [{ list: new Array(1) }, 'state.list[0]'],
    [{ size: Number.NaN }, 'state.size'],
    [{ run: () => {} }, 'state.run'],
    [new Map(), 'state'],
  ])('refuses what JSON would lose (%#)', (value, path) => {
    expect(() => plainCopy(value)).toThrow(`${path} can’t be kept as JSON.`);
  });

  it('takes a field called __proto__ for what it is', () => {
    const copy = plainCopy(JSON.parse('{"__proto__": {"isAdmin": true}}'));
    expect(Object.keys(copy)).toEqual(['__proto__']);
    expect(copy.isAdmin).toBeUndefined();
  });
});

describe('isSamePlain', () => {
  it('compares by value, in any order', () => {
    expect(isSamePlain({ a: 1, b: [{ c: null }] }, { b: [{ c: null }], a: 1 })).toBe(true);
  });

  it.each([
    [{ a: 1 }, { a: 2 }],
    [{ a: 1 }, { a: 1, b: 2 }],
    [{ a: 1 }, { b: 1 }],
    [[], {}],
    [null, {}],
    ['1', 1],
  ])('tells %j from %j', (a, b) => {
    expect(isSamePlain(a, b)).toBe(false);
    expect(isSamePlain(b, a)).toBe(false);
  });
});
