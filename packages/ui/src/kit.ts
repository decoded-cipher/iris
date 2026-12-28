/** What the parts of one editor share: its words and icons, the page's own where it gave any. */

import { type IconName, icon, sizedIcon } from './icons.js';

type Words = Readonly<Record<string, string>>;

/** The words of one part of the editor. Those of a tool are loaded with its code. */
export interface TextGroup<T extends Words = Words> {
  readonly id: string;
  readonly english: T;
}

export const textGroup = <T extends Words>(id: string, english: T): TextGroup<T> => ({
  id,
  // Every editor reads these, and a page can get at them.
  english: Object.freeze(english),
});

export interface KitOptions {
  /** By the group's id, then the word's. Anything left out stays English. */
  readonly text?: Readonly<Record<string, object | undefined>> | undefined;
  /** An `<svg>` as text, by the icon's name. */
  readonly icons?: Readonly<Partial<Record<IconName, string>>> | undefined;
}

export interface Kit {
  text<T extends Words>(group: TextGroup<T>): T;
  icon(name: IconName, attrs?: Record<string, string | number>): string;
}

export function createKit({ text = {}, icons = {} }: KitOptions = {}): Kit {
  const known = new Map<TextGroup, Words>();
  return {
    text<T extends Words>(group: TextGroup<T>): T {
      const words = known.get(group) ?? merge(group.english, text[group.id]);
      known.set(group, words);
      return words as T;
    },
    icon(name, attrs) {
      const own = icons[name];
      return own === undefined ? icon(name, attrs) : sizedIcon(own, attrs);
    },
  };
}

function merge(english: Words, given: object = {}): Words {
  const own = Object.entries(given).filter(
    ([key, word]) => Object.hasOwn(english, key) && typeof word === 'string',
  );
  return { ...english, ...Object.fromEntries(own) };
}

/** Put values in a text, where it says `{name}`. */
export function fillIn(text: string, values: Readonly<Record<string, string | number>>): string {
  return text.replace(/\{(\w+)\}/g, (mark, name: string) => String(values[name] ?? mark));
}
