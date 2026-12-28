/* @vitest-environment jsdom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { attachStripScroll } from './strip-scroll.js';

/** jsdom lays nothing out, so the strip gets its sizes and its limits here. */
function addStrip(): { strip: HTMLElement; button: HTMLButtonElement; onClick: () => void } {
  const strip = document.createElement('div');
  strip.className = 'iris-strip';
  strip.style.overflow = 'auto hidden';
  let position = 0;
  Object.defineProperties(strip, {
    scrollWidth: { value: 500 },
    clientWidth: { value: 300 },
    scrollLeft: {
      get: () => position,
      set: (next: number) => {
        position = Math.max(0, Math.min(200, next));
      },
    },
    setPointerCapture: { value: () => {} },
  });
  const button = document.createElement('button');
  const onClick = vi.fn();
  button.addEventListener('click', onClick);
  strip.append(button);
  document.body.append(strip);
  return { strip, button, onClick };
}

function point(target: Element, type: string, clientX: number, pointerType = 'mouse'): void {
  const event = new MouseEvent(type, { bubbles: true, clientX, buttons: 1 });
  target.dispatchEvent(Object.assign(event, { pointerType, pointerId: 1 }));
}
const later = (): Promise<void> => new Promise((resolve) => setTimeout(resolve));

describe('attachStripScroll', () => {
  let detach: () => void;
  beforeEach(() => {
    detach = attachStripScroll(document.body);
  });
  afterEach(() => {
    detach();
    document.body.replaceChildren();
  });

  it('drops the click some browsers send to the button after a drag, and only that one', async () => {
    const { strip, button, onClick } = addStrip();
    point(button, 'pointerdown', 100);
    point(button, 'pointermove', 90);
    point(button, 'pointermove', 40);
    point(button, 'pointerup', 40);
    button.click();
    expect(strip.scrollLeft).toBe(50);
    expect(onClick).not.toHaveBeenCalled();
    button.click();
    expect(onClick).toHaveBeenCalledOnce();

    // No click comes when the press is let go elsewhere.
    point(button, 'pointerdown', 100);
    point(button, 'pointermove', 90);
    point(button, 'pointerup', 90);
    await later();
    button.click();
    expect(onClick).toHaveBeenCalledTimes(2);
  });

  it('turns back at once after being dragged past its end', () => {
    const { strip, button } = addStrip();
    point(button, 'pointerdown', 600);
    point(button, 'pointermove', 590);
    point(button, 'pointermove', 100);
    expect(strip.scrollLeft).toBe(200);
    point(button, 'pointermove', 130);
    expect(strip.scrollLeft).toBe(170);
  });

  it('leaves fingers to the browser', () => {
    const { strip, button } = addStrip();
    point(button, 'pointerdown', 100, 'touch');
    point(button, 'pointermove', 40, 'touch');
    expect(strip.scrollLeft).toBe(0);
  });
});
