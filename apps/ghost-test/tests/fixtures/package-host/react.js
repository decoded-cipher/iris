// What a React page does. Without JSX, so that it needs no plugin.
import { IrisEditor } from 'iris-editor/react';
import { createElement as h, StrictMode, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import 'iris-editor/styles.css';

function picture(color) {
  const canvas = document.createElement('canvas');
  canvas.width = 600;
  canvas.height = 400;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 600, 400);
  return canvas.toDataURL('image/png');
}
const PICTURES = [picture('#4a90d9'), picture('#d94a4a')];

function App() {
  const editor = useRef(null);
  const [index, setIndex] = useState(0);
  const [isOpen, setIsOpen] = useState(true);
  const [edits, setEdits] = useState(null);
  const [log, setLog] = useState([]);
  const note = (text) => setLog((lines) => [...lines, text]);
  function next() {
    setIndex(1);
    // They belong to the picture before.
    setEdits(null);
  }
  return h(
    'main',
    null,
    h('button', { type: 'button', onClick: next }, 'Next picture'),
    h('button', { type: 'button', onClick: () => editor.current?.undo() }, 'Undo from code'),
    h('button', { type: 'button', onClick: () => setIsOpen(false) }, 'Remove'),
    h('output', null, log.join(' ')),
    isOpen &&
      h(IrisEditor, {
        ref: editor,
        src: PICTURES[index],
        edits,
        style: { height: 600 },
        onLoad: () => note('load'),
        onChange: ({ canUndo }) => note(canUndo ? 'edited' : 'clean'),
        onProcess(event) {
          note(event.dest.type);
          setEdits(event.edits);
        },
      }),
  );
}
createRoot(document.getElementById('root')).render(h(StrictMode, null, h(App)));
