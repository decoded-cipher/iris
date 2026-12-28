import { reducedMotion, scrollAxis } from './reveal.js';

const STRIPS = '.iris-strip, .iris-util-nav';

/** How far a press moves before it is a drag instead of a click. */
const DRAG_START_PX = 5;
/** Let go this long after the last move and the strip stays where it is. */
const REST_MS = 60;
/** How long a glide takes to die down. */
const GLIDE_MS = 325;
const WHEEL_LINE_PX = 16;

interface Drag {
  readonly strip: HTMLElement;
  readonly isSideways: boolean;
  readonly focused: Element | null;
  isMoving: boolean;
  /** Where the pointer was last, when, and how fast it went, in pixels per millisecond. */
  at: number;
  time: number;
  speed: number;
  /** Kept apart from the strip's own position, which the browser may round. */
  position: number;
}

/**
 * Let a mouse scroll the strips inside `editor` the way a finger can: by dragging them, also
 * from a button, with a glide at the end. The wheel moves a sideways strip too.
 */
export function attachStripScroll(editor: HTMLElement): () => void {
  let drag: Drag | undefined;
  let glideFrame = 0;
  let skipsClick = false;

  const stripAt = (target: EventTarget | null): HTMLElement | null =>
    target instanceof Element ? target.closest<HTMLElement>(STRIPS) : null;

  const positionOf = ({ strip, isSideways }: Drag): number =>
    isSideways ? strip.scrollLeft : strip.scrollTop;

  function moveBy(moving: Drag, distance: number): void {
    const { strip, isSideways } = moving;
    moving.position += distance;
    if (isSideways) strip.scrollLeft = moving.position;
    else strip.scrollTop = moving.position;
    // At an end the strip stops, and the way back starts there.
    const actual = positionOf(moving);
    if (Math.abs(actual - moving.position) > 1) moving.position = actual;
  }

  const stopGlide = (): void => cancelAnimationFrame(glideFrame);

  function glide(thrown: Drag): void {
    let last: number | undefined;
    const step = (now: number): void => {
      const passed = now - (last ?? now);
      last = now;
      moveBy(thrown, thrown.speed * passed);
      thrown.speed *= Math.exp(-passed / GLIDE_MS);
      if (Math.abs(thrown.speed) > 0.02) glideFrame = requestAnimationFrame(step);
    };
    glideFrame = requestAnimationFrame(step);
  }

  const onPointerDown = (event: PointerEvent): void => {
    stopGlide();
    skipsClick = false;
    drag = undefined;
    // Fingers and pens scroll by themselves.
    if (event.pointerType !== 'mouse' || event.button !== 0) return;
    const strip = stripAt(event.target);
    if (!strip) return;
    const isSideways = scrollAxis(strip) === 'x';
    const room = isSideways
      ? strip.scrollWidth - strip.clientWidth
      : strip.scrollHeight - strip.clientHeight;
    if (room < 1) return;
    drag = {
      strip,
      isSideways,
      focused: document.activeElement,
      isMoving: false,
      at: isSideways ? event.clientX : event.clientY,
      time: event.timeStamp,
      speed: 0,
      position: 0,
    };
  };

  const onPointerMove = (event: PointerEvent): void => {
    if (!drag || event.pointerType !== 'mouse') return;
    // Let go outside the editor before it became a drag.
    if ((event.buttons & 1) === 0) {
      drag = undefined;
      return;
    }
    const at = drag.isSideways ? event.clientX : event.clientY;
    if (!drag.isMoving) {
      if (Math.abs(at - drag.at) < DRAG_START_PX) return;
      start(drag, event);
    }
    const moved = drag.at - at;
    const passed = Math.max(1, event.timeStamp - drag.time);
    drag.speed = drag.speed * 0.4 + (moved / passed) * 0.6;
    drag.at = at;
    drag.time = event.timeStamp;
    moveBy(drag, moved);
  };

  function start(started: Drag, event: PointerEvent): void {
    started.isMoving = true;
    // From here on, so the strip doesn't jump. It may have scrolled since the press.
    started.at = started.isSideways ? event.clientX : event.clientY;
    started.position = positionOf(started);
    started.time = event.timeStamp;
    started.strip.dataset.dragging = '';
    started.strip.setPointerCapture(event.pointerId);
    // The press moved the focus. Scrolling shouldn't: a text may be being written.
    if (started.focused instanceof HTMLElement) started.focused.focus({ preventScroll: true });
  }

  const onPointerEnd = (event: PointerEvent): void => {
    const ended = drag;
    drag = undefined;
    if (!ended?.isMoving) return;
    delete ended.strip.dataset.dragging;
    skipsClick = true;
    // A press let go elsewhere is followed by no click at all.
    setTimeout(() => {
      skipsClick = false;
    });
    const isThrown = event.type === 'pointerup' && event.timeStamp - ended.time < REST_MS;
    if (isThrown && !reducedMotion()) glide(ended);
  };

  /** Safari would drag the color of a color field away. */
  const onDragStart = (event: DragEvent): void => {
    if (drag) event.preventDefault();
  };

  const onClick = (event: MouseEvent): void => {
    if (!skipsClick) return;
    skipsClick = false;
    event.preventDefault();
    event.stopPropagation();
  };

  const onWheel = (event: WheelEvent): void => {
    stopGlide();
    // With Ctrl it is a pinch.
    if (event.ctrlKey || Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
    const strip = stripAt(event.target);
    if (!strip || scrollAxis(strip) !== 'x' || strip.scrollWidth <= strip.clientWidth) return;
    // Also at the strip's end, where the page would start to move instead.
    event.preventDefault();
    const pixels = [1, WHEEL_LINE_PX, strip.clientWidth][event.deltaMode] ?? 1;
    strip.scrollLeft += event.deltaY * pixels;
  };

  editor.addEventListener('pointerdown', onPointerDown, true);
  editor.addEventListener('pointermove', onPointerMove);
  editor.addEventListener('pointerup', onPointerEnd);
  editor.addEventListener('pointercancel', onPointerEnd);
  editor.addEventListener('dragstart', onDragStart);
  editor.addEventListener('click', onClick, true);
  editor.addEventListener('keydown', stopGlide, true);
  // Early, because the emoji picker keeps the wheel to itself.
  editor.addEventListener('wheel', onWheel, { passive: false, capture: true });
  return () => {
    stopGlide();
    editor.removeEventListener('pointerdown', onPointerDown, true);
    editor.removeEventListener('pointermove', onPointerMove);
    editor.removeEventListener('pointerup', onPointerEnd);
    editor.removeEventListener('pointercancel', onPointerEnd);
    editor.removeEventListener('dragstart', onDragStart);
    editor.removeEventListener('click', onClick, true);
    editor.removeEventListener('keydown', stopGlide, true);
    editor.removeEventListener('wheel', onWheel, true);
  };
}
