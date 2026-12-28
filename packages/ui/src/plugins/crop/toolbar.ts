import { setIconText } from '../../dom/icon-text.js';
import type { IconName } from '../../icons.js';
import type { Kit } from '../../kit.js';
import { CROP_TEXT } from './text.js';

export interface CropToolbar {
  readonly container: HTMLDivElement;
  readonly shapeButton: HTMLButtonElement;
  readonly boundaryButton: HTMLButtonElement;
}

export function buildCropToolbar(options: {
  kit: Kit;
  onRotateLeft(): void;
  onFlip(axis: 'horizontal' | 'vertical'): void;
  onShape(): void;
  onBoundary(): void;
}): CropToolbar {
  const { kit } = options;
  const text = kit.text(CROP_TEXT);
  const container = document.createElement('div');
  container.className = 'iris-crop-toolbar iris-strip';
  container.setAttribute('role', 'group');
  container.setAttribute('aria-label', text.actions);

  function action(name: IconName, label: string, onClick: () => void): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'iris-action';
    setIconText(button, kit.icon(name), label);
    button.addEventListener('click', onClick);
    return button;
  }

  function opener(name: IconName, label: string, onClick: () => void): HTMLButtonElement {
    const button = action(name, label, onClick);
    button.setAttribute('aria-haspopup', 'dialog');
    button.setAttribute('aria-expanded', 'false');
    return button;
  }

  const shapeButton = opener('cropShape', text.shape, options.onShape);
  const boundaryButton = opener('cropBoundary', text.boundary, options.onBoundary);
  container.append(
    action('rotateLeft', text.rotateLeft, options.onRotateLeft),
    action('flipHorizontal', text.flipHorizontal, () => options.onFlip('horizontal')),
  );
  if (!kit.hides('flipVertical')) {
    container.append(action('flipVertical', text.flipVertical, () => options.onFlip('vertical')));
  }
  if (!kit.hides('cropShape')) container.append(shapeButton);
  if (kit.choices.crop.boundary) container.append(boundaryButton);
  return { container, shapeButton, boundaryButton };
}
