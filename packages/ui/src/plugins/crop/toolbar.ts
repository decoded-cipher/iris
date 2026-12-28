import { type IconName, icon } from '../../icons.js';

export interface CropToolbar {
  readonly container: HTMLDivElement;
  readonly shapeButton: HTMLButtonElement;
}

export function buildCropToolbar(handlers: {
  onRotateLeft(): void;
  onFlip(axis: 'horizontal' | 'vertical'): void;
  onShape(): void;
}): CropToolbar {
  const container = document.createElement('div');
  container.className = 'iris-crop-toolbar iris-strip';
  container.setAttribute('role', 'group');
  container.setAttribute('aria-label', 'Crop actions');

  const shapeButton = action('cropShape', 'Crop shape', handlers.onShape);
  shapeButton.setAttribute('aria-haspopup', 'dialog');
  shapeButton.setAttribute('aria-expanded', 'false');
  container.append(
    action('rotateLeft', 'Rotate left', handlers.onRotateLeft),
    action('flipHorizontal', 'Flip horizontal', () => handlers.onFlip('horizontal')),
    action('flipVertical', 'Flip vertical', () => handlers.onFlip('vertical')),
    shapeButton,
  );
  return { container, shapeButton };
}

function action(name: IconName, label: string, onClick: () => void): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'iris-action';
  button.innerHTML = `${icon(name)}<span>${label}</span>`;
  button.addEventListener('click', onClick);
  return button;
}
