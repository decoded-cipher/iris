/** Full `#rrggbb` for a stored colour. Anything that isn't hex shows as black. */
export function expandHex(color: string): string {
  if (/^#[0-9a-f]{6}$/i.test(color)) return color;
  return parseHex(color) ?? '#000000';
}

/** A typed colour as `#rrggbb`: any case, `#` optional, three digits allowed. */
export function parseHex(value: string): string | null {
  const digits = value.replace(/^#/, '').toLowerCase();
  if (/^[0-9a-f]{6}$/.test(digits)) return `#${digits}`;
  if (/^[0-9a-f]{3}$/.test(digits)) return `#${digits.replace(/./g, '$&$&')}`;
  return null;
}
