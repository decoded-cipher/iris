import { setIconText } from '../../dom/icon-text.js';
import type { IconName } from '../../icons.js';
import type { Kit } from '../../kit.js';
import { CROP_TEXT } from './text.js';

export interface CropToolbar {
  readonly container: HTMLDivElement;
  readonly shapeButton: HTMLButtonElement;
}

export function buildCropToolbar(options: {
  kit: Kit;
  onRotateLeft(): void;
  onFlip(axis: 'horizontal' | 'vertical'): void;
  onShape(): void;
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

  const shapeButton = action('cropShape', text.shape, options.onShape);
  shapeButton.setAttribute('aria-haspopup', 'dialog');
  shapeButton.setAttribute('aria-expanded', 'false');
  container.append(
    action('rotateLeft', text.rotateLeft, options.onRotateLeft),
    action('flipHorizontal', text.flipHorizontal, () => options.onFlip('horizontal')),
  );
  if (!kit.hides('flipVertical')) {
    container.append(action('flipVertical', text.flipVertical, () => options.onFlip('vertical')));
  }
  if (!kit.hides('cropShape')) container.append(shapeButton);
  return { container, shapeButton };
}
