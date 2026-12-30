import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SourceImage } from '../plugins/utility.js';

const picture = { width: 1, height: 1 } as SourceImage;

describe('the code for saving', () => {
  const load = vi.fn();
  beforeEach(() => {
    vi.resetModules();
    load.mockReset();
    vi.doMock('./saving.js', load);
  });

  it('is only loaded once it is used', async () => {
    const bakeFill = vi.fn(async () => picture);
    load.mockResolvedValue({ bakeFill });
    const later = await import('./later.js');
    expect(load).not.toHaveBeenCalled();
    const state = { color: '#ff0000' };
    expect(await later.bakeFill(state, picture)).toBe(picture);
    expect(bakeFill).toHaveBeenCalledWith(state, picture);
    expect(load).toHaveBeenCalledOnce();
  });

  it('says so when it can’t be loaded', async () => {
    load.mockRejectedValue(new Error('Failed to fetch'));
    const later = await import('./later.js');
    await expect(later.canEncodeMime('image/webp')).rejects.toMatchObject({
      name: 'EditorError',
      code: 'partNotLoaded',
    });
  });

  it('can fail to get ready without a word', async () => {
    const onUnhandled = vi.fn();
    process.on('unhandledRejection', onUnhandled);
    load.mockRejectedValue(new Error('Failed to fetch'));
    const later = await import('./later.js');
    later.prepareSaving();
    await vi.waitFor(() => expect(load).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 10));
    process.off('unhandledRejection', onUnhandled);
    expect(onUnhandled).not.toHaveBeenCalled();
  });
});
