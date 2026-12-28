import { describe, expect, it } from 'vitest';
import { expandHex, hexOf, hsvOf, opacityOf, parseHex, withOpacity } from './hex.js';

describe('colours', () => {
  it('reads what people type', () => {
    expect(parseHex('FFF')).toBe('#ffffff');
    expect(parseHex('#0074D9')).toBe('#0074d9');
    expect(parseHex('#0074d980')).toBe('#0074d980');
    expect(parseHex('blue')).toBeNull();
  });

  it('keeps the opacity apart from the colour', () => {
    expect(expandHex('#0074d980')).toBe('#0074d9');
    expect(opacityOf('#0074d980')).toBeCloseTo(0.5, 1);
    expect(opacityOf('#0074d9')).toBe(1);
    expect(withOpacity('#0074d980', 1)).toBe('#0074d9');
    expect(withOpacity('#0074d9', 0.5)).toBe('#0074d980');
    expect(withOpacity('#0074d9', 0)).toBeNull();
  });

  it.each(['#ffffff', '#000000', '#0074d9', '#ff4136', '#2ecc40', '#b10dc9', '#aaaaaa'])(
    'goes to hue and back: %s',
    (hex) => expect(hexOf(hsvOf(hex))).toBe(hex),
  );
});
