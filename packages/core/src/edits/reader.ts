/** Checks data from outside piece by piece, and copies only what it knows. */

import { EditorError } from '../editor-error.js';

/** Gives back the value if it is right. `path` says where it is in the data, for the error. */
export type Read<T> = (value: unknown, path: string) => T;

/** A reader for every field, so a new field can't be forgotten. */
export type Fields<T> = { readonly [K in keyof T]-?: Read<T[K]> };

export function wrong(path: string): never {
  throw new EditorError(
    'editsWrong',
    `The saved edits can’t be read: ${path || 'they'} ${path ? 'is' : 'are'} wrong.`,
  );
}

export const number: Read<number> = (value, path) =>
  typeof value === 'number' && Number.isFinite(value) ? value : wrong(path);

/** A number brought between the two. */
export const between =
  (min: number, max: number): Read<number> =>
  (value, path) =>
    Math.min(max, Math.max(min, number(value, path)));

export const positive: Read<number> = (value, path) => {
  const size = number(value, path);
  return size > 0 ? size : wrong(path);
};

export const flag: Read<boolean> = (value, path) =>
  typeof value === 'boolean' ? value : wrong(path);

export const text: Read<string> = (value, path) =>
  typeof value === 'string' ? value : wrong(path);

export const textThat =
  (isRight: (value: string) => boolean): Read<string> =>
  (value, path) => {
    const given = text(value, path);
    return isRight(given) ? given : wrong(path);
  };

export const oneOf =
  <T>(...values: readonly T[]): Read<T> =>
  (value, path) => {
    const at = values.indexOf(value as T);
    return at < 0 ? wrong(path) : (values[at] as T);
  };

export const optional =
  <T>(read: Read<T>): Read<T | undefined> =>
  (value, path) =>
    value === undefined ? undefined : read(value, path);

export const orNull =
  <T>(read: Read<T>): Read<T | null> =>
  (value, path) =>
    value === null ? null : read(value, path);

export const listOf =
  <T>(read: Read<T>): Read<readonly T[]> =>
  (value, path) =>
    Array.isArray(value)
      ? value.map((item: unknown, index) => read(item, `${path}[${index}]`))
      : wrong(path);

export const object =
  <T extends object>(fields: Fields<T>): Read<T> =>
  (value, path) => {
    const from = recordOf(value, path);
    const result: Partial<T> = {};
    for (const key of Object.keys(fields) as (keyof T & string)[]) {
      const read = fields[key](from[key], path ? `${path}.${key}` : key);
      if (read !== undefined) result[key] = read;
    }
    // Every field has been read, and one that must be there can't be undefined.
    return result as T;
  };

export function recordOf(value: unknown, path: string): Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : wrong(path);
}
