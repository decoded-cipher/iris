import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { keepAboveKeyboard } from './keyboard-space.js';

describe('keepAboveKeyboard', () => {
  let editor: HTMLElement;
  let stop: () => void;
  let viewport: EventTarget & { height: number; offsetTop: number; scale: number };
  const show = (height: number, scale = 1, offsetTop = 0): void => {
    Object.assign(viewport, { height, scale, offsetTop });
    viewport.dispatchEvent(new Event('resize'));
  };

  beforeEach(() => {
    viewport = Object.assign(new EventTarget(), { height: 800, offsetTop: 0, scale: 1 });
    vi.stubGlobal('visualViewport', viewport);
    vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(800);
    editor = document.createElement('div');
    document.body.append(editor);
    stop = keepAboveKeyboard(editor);
  });

  afterEach(() => {
    stop();
    editor.remove();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('shrinks to the space above the keyboard and grows back', () => {
    show(480, 1, 20);
    expect(editor.style.height).toBe('480px');
    expect(editor.style.top).toBe('20px');
    show(800);
    expect(editor.style.height).toBe('');
    expect(editor.classList.contains('is-typing')).toBe(false);
  });

  it("ignores the browser's own bars and a zoomed page", () => {
    show(740);
    expect(editor.style.height).toBe('');
    show(400, 2);
    expect(editor.style.height).toBe('');
  });

  it('stops when the editor closes', () => {
    stop();
    show(480);
    expect(editor.style.height).toBe('');
  });
});
