/** Plain data: what comes back the same after it was kept as JSON. */

/** A copy that can't be changed. Throws for anything that JSON would lose. */
export function plainCopy<T>(value: T, path = 'state'): T {
  return copy(value, path) as T;
}

function copy(value: unknown, path: string): unknown {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return value;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (Array.isArray(value)) {
    return Object.freeze(Array.from(value, (item, index) => copy(item, `${path}[${index}]`)));
  }
  if (isPlainObject(value)) {
    const fields = Object.entries(value).filter(([, field]) => field !== undefined);
    return Object.freeze(
      Object.fromEntries(fields.map(([key, field]) => [key, copy(field, `${path}.${key}`)])),
    );
  }
  throw new TypeError(`${path} can’t be kept as JSON.`);
}

/** Not a `Date`, a `Map` or an element. Objects of another window count too. */
function isPlainObject(value: unknown): value is object {
  if (typeof value !== 'object' || value === null) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === null || Object.getPrototypeOf(prototype) === null;
}

/** Whether two pieces of plain data are the same, in whatever order their fields are. */
export function isSamePlain(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const fields = Object.entries(a);
  return (
    fields.length === Object.keys(b).length &&
    fields.every(
      ([key, field]) =>
        Object.hasOwn(b, key) && isSamePlain(field, (b as Record<string, unknown>)[key]),
    )
  );
}
