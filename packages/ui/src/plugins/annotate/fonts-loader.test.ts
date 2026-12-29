/* @vitest-environment jsdom */
import type { SavedShape } from 'iris-editor-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { prepareTextFonts, requestAnnotateFonts, watchFonts } from './fonts-loader.js';

// jsdom's `document.fonts` doesn't implement the FontFaceSet event API, so
// install a minimal EventTarget-backed stub to exercise the load→repaint path.
beforeEach(() => {
  const target = new EventTarget() as EventTarget & { ready: Promise<unknown> };
  target.ready = Promise.resolve();
  Object.defineProperty(document, 'fonts', { configurable: true, value: target });
});

afterEach(() => {
  document.getElementById('iris-annotate-fonts')?.remove();
  vi.restoreAllMocks();
});

describe('fonts for text', () => {
  it('injects the Bunny stylesheet link once (idempotent)', () => {
    void requestAnnotateFonts();
    void requestAnnotateFonts();
    const links = document.querySelectorAll('#iris-annotate-fonts');
    expect(links.length).toBe(1);
    expect((links[0] as HTMLLinkElement).href).toContain('fonts.bunny.net');
  });

  it('calls onFontsChanged when a font batch finishes loading', () => {
    const onChanged = vi.fn();
    const stop = watchFonts(onChanged);
    // A web font swaps in async with different metrics; the canvas must repaint
    // on this event or committed text renders stale and "jumps" on next interaction.
    document.fonts.dispatchEvent(new Event('loadingdone'));
    expect(onChanged).toHaveBeenCalled();
    stop();
  });

  it('stops notifying after cleanup', () => {
    const onChanged = vi.fn();
    const stop = watchFonts(onChanged);
    stop();
    onChanged.mockClear();
    document.fonts.dispatchEvent(new Event('loadingdone'));
    expect(onChanged).not.toHaveBeenCalled();
  });
});

describe('fonts of texts that come with a picture', () => {
  const TEXT: SavedShape = {
    kind: 'text',
    x: 0,
    y: 0,
    text: 'Hi',
    fontSize: 20,
    color: '#000',
    textAlign: 'left',
    fontFamily: 'inter',
    fontWeight: 'normal',
    fontStyle: 'normal',
  };
  const load = vi.fn(async () => []);
  const link = (): HTMLElement | null => document.getElementById('iris-annotate-fonts');
  beforeEach(() => {
    load.mockClear();
    Object.assign(document.fonts, { load });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('are asked for first, for the letters in the text', async () => {
    const ready = prepareTextFonts([TEXT], false);
    expect(load).not.toHaveBeenCalled();
    link()?.dispatchEvent(new Event('load'));
    await ready;
    expect(load).toHaveBeenCalledWith(expect.stringContaining('Inter'), 'Hi');
  });

  it('never keep the picture waiting for long', async () => {
    vi.useFakeTimers();
    load.mockImplementationOnce(() => new Promise(() => {}));
    const ready = prepareTextFonts([TEXT], false);
    await vi.advanceTimersByTimeAsync(6000);
    await ready;
  });

  it('get the full wait, however long ago the list was asked for', async () => {
    vi.useFakeTimers();
    void requestAnnotateFonts();
    await vi.advanceTimersByTimeAsync(10_000);
    const isReady = vi.fn();
    const ready = prepareTextFonts([TEXT], false).then(isReady);
    await vi.advanceTimersByTimeAsync(1000);
    expect(isReady).not.toHaveBeenCalled();
    link()?.dispatchEvent(new Event('load'));
    await ready;
    expect(load).toHaveBeenCalledWith(expect.stringContaining('Inter'), 'Hi');
  });

  it('are asked for again after a failure', async () => {
    const ready = prepareTextFonts([TEXT], false);
    link()?.dispatchEvent(new Event('error'));
    await ready;
    expect(link()).toBeNull();
  });

  it("are not the service's when the page has its own, or no text needs them", async () => {
    await prepareTextFonts([TEXT], true);
    await prepareTextFonts([{ ...TEXT, fontFamily: 'system' }], false);
    await prepareTextFonts([], false);
    expect(link()).toBeNull();
  });
});
