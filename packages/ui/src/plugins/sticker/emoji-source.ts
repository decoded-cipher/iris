import text from './emoji-list.txt?raw';

export async function getEmojiText(): Promise<string> {
  return text;
}
