// What a page does that installs the packages and has a build of its own.
import { openEditor } from 'iris-editor';
import 'iris-editor-ui/styles.css';

const canvas = document.createElement('canvas');
canvas.width = 1200;
canvas.height = 800;
const ctx = canvas.getContext('2d');
ctx.fillStyle = '#4a90d9';
ctx.fillRect(0, 0, 1200, 800);
const src = canvas.toDataURL('image/png');

window.openEditor = (options) => openEditor({ src, ...options });

let logo;

/** A tool of the page's own: a red logo in the corner, in a chosen size. */
window.stamp = {
  id: 'stamp',
  label: 'Stamp',
  icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 21h16M6 17h12v-3l-4-2V6a2 2 0 0 0-4 0v6l-4 2z"/></svg>',
  state: { size: 0 },
  open(tool) {
    const label = document.createElement('label');
    const slider = document.createElement('input');
    slider.type = 'range';
    slider.max = 50;
    slider.value = tool.state.size;
    slider.addEventListener('input', () => tool.set({ size: slider.valueAsNumber }));
    slider.addEventListener('change', () => tool.commit());
    label.append('Logo size', slider);
    const button = document.createElement('button');
    button.textContent = 'No logo';
    button.addEventListener('click', () => {
      slider.value = 0;
      tool.set({ size: 0 });
      tool.commit();
    });
    tool.panel.append(label, button);
  },
  async prepare() {
    logo ??= await loadImage('/logo.svg');
  },
  paint(ctx, { size }, picture) {
    const side = (picture.height * size) / 100;
    ctx.drawImage(logo, picture.width - side, picture.height - side, side, side);
  },
};

async function loadImage(src) {
  const image = new Image();
  image.src = src;
  await image.decode();
  return image;
}
