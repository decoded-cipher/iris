import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const LIST = 'flags\t🏁\tchequered flag';
const ONLINE =
  /^https:\/\/cdn\.jsdelivr\.net\/npm\/iris-editor-ghost@\d+\.\d+\.\d+\/dist\/emoji\.txt$/;

describe('the emoji list for Ghost', () => {
  const download = vi.fn<typeof fetch>();
  // A fresh copy each time, as it keeps what it got.
  const get = async () => (await import('./emoji-source.js')).getEmojiText;

  beforeEach(() => {
    vi.resetModules();
    download.mockReset();
    vi.stubGlobal('fetch', download);
  });
  afterEach(() => vi.unstubAllGlobals());

  const placesAsked = (): string[] => download.mock.calls.map(([place]) => String(place));

  it('comes from beside the editor, once', async () => {
    download.mockImplementation(async () => new Response(LIST));
    const getEmojiText = await get();
    expect(await getEmojiText()).toBe(LIST);
    expect(await getEmojiText()).toBe(LIST);
    expect(placesAsked()).toEqual([expect.stringMatching(/\/emoji\.txt$/)]);
    expect(download.mock.calls[0]?.[1]).toMatchObject({
      credentials: 'omit',
      integrity: expect.stringMatching(/^sha256-.{43}=$/),
    });
  });

  it('is asked for once when the button is pressed three times', async () => {
    download.mockImplementation(async () => new Response(LIST));
    const getEmojiText = await get();
    const lists = await Promise.all([getEmojiText(), getEmojiText(), getEmojiText()]);
    expect(lists).toEqual([LIST, LIST, LIST]);
    expect(download).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['isn’t there', async () => new Response('Not found', { status: 404 })],
    ['is another file', async () => Promise.reject(new TypeError('Failed integrity check'))],
  ])('comes from npm, in the same version, when it %s', async (_, answer) => {
    download.mockImplementationOnce(answer).mockResolvedValueOnce(new Response(LIST));
    expect(await (await get())()).toBe(LIST);
    expect(placesAsked()[1]).toMatch(ONLINE);
  });

  it('can be asked for again after a failure', async () => {
    download.mockRejectedValue(new TypeError('Failed to fetch'));
    const getEmojiText = await get();
    await expect(getEmojiText()).rejects.toThrow('couldn’t be downloaded');
    download.mockResolvedValue(new Response(LIST));
    expect(await getEmojiText()).toBe(LIST);
  });
});
