/** Colours are stored as `#rrggbb`, or `#rrggbbaa` when partly see-through. */

const LONG = /^[0-9a-f]{6}([0-9a-f]{2})?$/;

/** `#rrggbb` for a stored colour, without its opacity. Anything that isn't hex shows as black. */
export function expandHex(color: string): string {
  return parseHex(color)?.slice(0, 7) ?? '#000000';
}

/** A typed colour: any case, `#` optional, three digits allowed. */
export function parseHex(value: string): string | null {
  const digits = value.replace(/^#/, '').toLowerCase();
  if (LONG.test(digits)) return `#${digits}`;
  if (/^[0-9a-f]{3}$/.test(digits)) return `#${digits.replace(/./g, '$&$&')}`;
  return null;
}

/** 0 to 1; `null` is fully see-through. */
export function opacityOf(color: string | null): number {
  if (color === null) return 0;
  const digits = parseHex(color)?.slice(7);
  return digits ? Number.parseInt(digits, 16) / 255 : 1;
}

export function withOpacity(color: string, opacity: number): string | null {
  if (opacity <= 0) return null;
  const hex = expandHex(color);
  if (opacity >= 1) return hex;
  return hex + twoDigits(opacity * 255);
}

export interface Hsv {
  /** 0 to 360. */
  readonly h: number;
  /** 0 to 1. */
  readonly s: number;
  /** 0 to 1. */
  readonly v: number;
}

export function hsvOf(color: string): Hsv {
  const hex = expandHex(color);
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16));
  const v = Math.max(r, g, b);
  const range = v - Math.min(r, g, b);
  let h = 0;
  if (range > 0) {
    if (v === r) h = ((g - b) / range + 6) % 6;
    else if (v === g) h = (b - r) / range + 2;
    else h = (r - g) / range + 4;
  }
  return { h: h * 60, s: v === 0 ? 0 : range / v, v: v / 255 };
}

export function hexOf({ h, s, v }: Hsv): string {
  const part = (n: number): string => {
    const k = (n + h / 60) % 6;
    return twoDigits((v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255);
  };
  return `#${part(5)}${part(3)}${part(1)}`;
}

function twoDigits(value: number): string {
  return Math.round(value).toString(16).padStart(2, '0');
}
