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
