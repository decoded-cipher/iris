import text from './emoji-list.txt?raw';

/** Async, as the build for Ghost has `ghost/src/emoji-source.ts` in place of this file. */
export async function getEmojiText(): Promise<string> {
  return text;
}
