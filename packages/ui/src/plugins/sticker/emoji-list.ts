import { getEmojiText } from './emoji-source.js';
import type { EMOJI_TEXT } from './emoji-text.js';

export interface EmojiEntry {
  readonly char: string;
  /** In English. For the search, and for screen readers. */
  readonly name: string;
}

export interface EmojiGroup {
  readonly id: keyof typeof EMOJI_TEXT.english;
  readonly emojis: ReadonlyArray<EmojiEntry>;
}

/** The emoji of the picker. Rejects when the list can't be downloaded. */
export async function readEmojiGroups(): Promise<ReadonlyArray<EmojiGroup>> {
  const lines = (await getEmojiText()).trim().split('\n');
  return lines.map((line) => {
    const [id, chars = '', names = ''] = line.split('\t');
    const nameOf = names.split('|');
    return {
      // From our own file. A test checks that every group in it has a word.
      id: id as EmojiGroup['id'],
      emojis: chars.split(' ').map((char, i) => ({ char, name: nameOf[i] ?? '' })),
    };
  });
}
