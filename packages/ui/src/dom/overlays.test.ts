import { afterEach, describe, expect, it, vi } from 'vitest';
import { isTopOverlay, pushOverlay, removeOverlay } from './overlays.js';

describe('overlays', () => {
  const opened: HTMLElement[] = [];
  function openIn(editor: HTMLElement, onPressOutside = () => {}): HTMLElement {
    const overlay = document.createElement('div');
    editor.append(overlay);
    pushOverlay(overlay, onPressOutside);
    opened.push(overlay);
    return overlay;
  }
  function addEditor(): HTMLElement {
    const editor = document.createElement('div');
    editor.className = 'iris-editor';
    document.body.append(editor);
    return editor;
  }
  afterEach(() => {
    for (const overlay of opened.splice(0)) removeOverlay(overlay);
    document.body.replaceChildren();
  });

  it('has a top one in each editor', () => {
    const [one, two] = [addEditor(), addEditor()];
    const below = openIn(one);
    const above = openIn(one);
    const other = openIn(two);
    expect([below, above, other].map(isTopOverlay)).toEqual([false, true, true]);
    above.remove();
    expect(isTopOverlay(below)).toBe(true);
  });

  it('tells it when the page outside its editor is pressed', () => {
    const [one, two] = [addEditor(), addEditor()];
    const onPressOutside = vi.fn();
    openIn(one, onPressOutside);
    one.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(onPressOutside).not.toHaveBeenCalled();
    two.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(onPressOutside).toHaveBeenCalledOnce();
    one.remove();
    two.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(onPressOutside).toHaveBeenCalledOnce();
  });
});
