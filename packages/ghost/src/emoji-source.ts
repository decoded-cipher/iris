/**
 * In place of the file of this name in `ui`. The list is a seventh of the editor, and few people
 * open it, so Ghost's two files are without it. It is downloaded once somebody asks for it.
 */

/** Set by the build. */
declare const EMOJI_LIST: { readonly online: string; readonly integrity: string };

let list: Promise<string> | undefined;

/** Downloaded once, however often the button is pressed. After a failure, the next press tries again. */
export function getEmojiText(): Promise<string> {
  list ??= download().catch((error: unknown) => {
    list = undefined;
    throw error;
  });
  return list;
}

async function download(): Promise<string> {
  // Not in one line, or the build takes the list for a file to put in the bundle.
  const here = import.meta.url;
  // It is beside this file, except where somebody uploaded the two files to Ghost.
  for (const place of [() => new URL('emoji.txt', here).href, () => EMOJI_LIST.online]) {
    try {
      const answer = await fetch(place(), {
        // Also refuses an error page, or the list of another version.
        integrity: EMOJI_LIST.integrity,
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
      });
      if (answer.ok) return await answer.text();
    } catch {
      // Then the next place.
    }
  }
  throw new Error('The list of emoji couldn’t be downloaded.');
}
