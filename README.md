# Iris

A light image editor for [Ghost](https://ghost.org). It opens from Ghost's **Edit image** button, and saves the edited picture back into your post.

Named after the Greek goddess of the rainbow. Built on [Kalotyp](https://github.com/magicpages/kalotyp) by Magic Pages.

> Iris is still being built. What's out is an early test version (`0.1.0-alpha.1`), so expect changes.

## What it does

- **Crop**: drag the handles or the picture, pick a shape, or type exact pixels. It can reach outside the picture to add space around it, or cut out a circle. Rotate, flip, straighten and scale are here too.
- **Filter**: thirteen ready-made looks.
- **Finetune**: brightness, contrast, saturation, exposure, temperature, gamma, clarity and vignette.
- **Redact**: hide parts of a picture with pixels, blur or a solid block, at any angle.
- **Annotate**: freehand, highlighter, eraser, paths, lines, arrows, rectangles, ellipses and text. Move, turn and resize one, or several at once.
- **Frame**: nine borders in any colour, with their own size, offset and corners.
- **Fill**: a colour behind the see-through parts of a picture.
- **Sticker**: emoji, numbered markers, AI-content labels, and your own images.
- **Resize**: set the width, the height or both, up to 8000 pixels a side.

Every edit stays changeable until you save. It also has undo, redo and revert, works with only a keyboard, fits phones, and can save as a different format or quality. It's about 122 KB compressed and sends no usage data.

## Install

You need a self-hosted Ghost, [Node.js](https://nodejs.org) and [pnpm](https://pnpm.io).

1. Build the two files. They land in `packages/ghost/dist`.

   ```bash
   pnpm install
   pnpm build
   ```

2. In Ghost admin, open **Settings → Integrations → Pintura** and turn it on.
3. Upload `iris.js` as the script and `iris.css` as the styles.

"Pintura" is only what Ghost calls its image-editor setting. Iris isn't affiliated with or endorsed by the editor of that name.

To load the files from an address instead, set `pintura__js` and `pintura__css` in Ghost's environment and restart Ghost.

## In your own page

The same two files work on any page.

```html
<link rel="stylesheet" href="iris.css" />
<div id="editor" style="height: 600px"></div>

<script type="module">
  import './iris.js';

  const editor = window.iris.openEditor({
    src: 'photo.jpg',
    container: document.getElementById('editor'),
  });
  editor.on('process', ({ dest }) => {
    // `dest` is the edited picture, as a File.
  });
</script>
```

The editor fills the container and arranges itself for that size, so give the container a height. It needs at least 320 × 400 pixels, and more is comfortable. A page can hold several editors. Each one stays open after Save, until you call `editor.destroy()`.

Leave `container` out and the editor covers the whole screen until it is saved or closed.

### From code

```js
await editor.load('another.jpg'); // drops the edits, without asking
await editor.undo();
await editor.redo();
await editor.reset();
const edits = await editor.getEdits();
const file = await editor.export({ format: 'image/webp', quality: 0.8 });

editor.on('change', ({ hasEdits, canUndo, canRedo }) => {});
```

`export` neither closes the editor nor emits `process`, so it also suits a Save button of your own, or saving now and then. The calls wait for the picture to open, and run in the order you make them.

| Event | When |
|---|---|
| `load` | A picture is open, with its `width` and `height` |
| `change` | An edit was made, undone, redone or reset |
| `process` | The user pressed Save, with the picture as `dest` and its `edits` |
| `loaderror`, `saveerror` | Opening or saving failed, with a `message` |
| `destroy` | The editor has closed |

### Saving edits to change them later

A saved picture is flat: nothing in it can be moved any more. Keep the edits beside it, and the user can go on from there another day.

```js
editor.on('process', ({ dest, edits }) => {
  localStorage.setItem('photo.jpg', JSON.stringify(edits));
});

// Later, with the original picture:
const edits = JSON.parse(localStorage.getItem('photo.jpg'));
window.iris.openEditor({ src: 'photo.jpg', edits });
```

`edits` is plain data, so it can be kept wherever JSON can. `null` means there are none. `editor.load(src, { edits })` takes them too, and `editor.getEdits()` gives them at any time.

- They don't contain the picture, so **keep the original**. If something in it was redacted, keep it where only its owner can get it. The edits hold every text and sticker as well, so treat them the same way.
- They only fit the picture they were made on. If its size is different, or the edits can't be read, the picture isn't opened and `loaderror` says why.
- Newer versions of Iris can open edits saved by older ones.

### Your own tools

A page can add tools to the editor. One draws on the picture, and gets a panel for its controls. This one writes a line at the bottom:

```js
const caption = {
  id: 'caption',
  label: 'Caption',
  icon: '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M4 18h16M4 13h10"/></svg>',
  state: { text: '' }, // what it starts with: nothing is drawn yet
  open({ panel, state, set, commit }) {
    const field = document.createElement('input');
    field.type = 'text';
    field.placeholder = 'Caption';
    field.value = state.text;
    field.addEventListener('input', () => set({ text: field.value }));
    field.addEventListener('change', () => commit());
    panel.append(field);
  },
  paint(ctx, { text }, { width, height }) {
    const size = height / 20;
    ctx.font = `600 ${size}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillStyle = 'white';
    ctx.fillText(text, width / 2, height - size);
  },
};

window.iris.openEditor({ src: 'photo.jpg', customTools: [caption] });
```

`set` changes the state and draws again, and `commit` makes the changes one step to undo. `paint` draws both what is on the screen and the saved picture, always in the picture's own pixels. The rest works by itself: undo, revert, and saving the edits.

- The state has to be plain data that JSON can hold.
- If `paint` needs an image or a font, load it in `prepare(state)` and return a promise. The editor waits for it. An image from another site needs its permission (CORS), or the picture can't be saved.
- Give the tool to every editor that opens its edits. Without it the picture isn't opened, as the drawing would be missing.
- Edits can come from anywhere. `read(saved)` lets the tool check its state first.
- These tools draw over all other edits, and only Resize comes after them. They can't change the pixels under them, and get no presses on the picture.

### Your own look and language

```js
window.iris.openEditor({
  src: 'photo.jpg',
  tools: ['crop', 'filter', 'annotate'], // only these, in this order
  text: { editor: { save: 'Fertig' }, tools: { crop: 'Zuschneiden' } },
  icons: { crop: '<svg viewBox="0 0 24 24">…</svg>' },
  theme: 'auto', // follows the system; or 'dark' or 'light'
  output: { format: 'image/webp', maxWidth: 2000 },
});
```

- **Text.** `window.iris.english` holds every word of the editor, to start a translation from. What you leave out stays English. Keep the parts in curly brackets, such as `{name}`: the editor fills them in.
- **Icons.** Each is an `<svg>` as text, by its name in [`icons.ts`](packages/ui/src/icons.ts). It goes on the page as it is, so never use one that a user sent you.
- **Files.** `output` takes `format`, `quality`, `stripMetadata`, `maxWidth` and `maxHeight`. What you set there disappears from the user's Settings. A picture over the largest size is made smaller only as it is saved, so Resize still shows its full size.

Colours, corners and the font are set in your own styles:

```css
.iris-editor {
  --iris-accent: #3b82f6;
  --iris-on-accent: white;
}
```

| Variable | What it's for |
|---|---|
| `--iris-background` | The editor |
| `--iris-foreground` | Text, icons and outlines |
| `--iris-raised` | Lists, menus and dialogs |
| `--iris-accent` | The Done button, and the chosen filter or frame |
| `--iris-on-accent` | The text on the Done button |
| `--iris-radius` | The corners of fields, lists and pop-ups |
| `--iris-outer-radius` | The corners of the editor itself |
| `--iris-font` | The font of the editor, not of texts on the picture |

`.iris-editor[data-theme="light"]` sets them for the light theme only, and `"dark"` for the dark one.

### Your own parts

These options take the place of what the editor uses by itself:

| Option | Instead of | Give it |
|---|---|---|
| `confirm` | The browser's question before edits are lost | A function that gets the question and returns true or false, or a promise of it |
| `fetch` | `window.fetch` for a picture's address | A function like it, to add a sign-in header for example |
| `storage` | `localStorage` for settings and stickers | An object like it, or `null` to keep nothing |
| `fonts` | The built-in text fonts | A list such as `[{ label: 'Acme', family: '"Acme Sans", sans-serif' }]`. Load the fonts in your page |

All options, methods and events are described in [`types.ts`](packages/editor/src/types.ts).

## Fonts and stickers

- The built-in text fonts load from [fonts.bunny.net](https://fonts.bunny.net) once you use the Text tool, or open edits that have a text in one of them. If it can't be reached, Iris uses the system font. With a content security policy, allow it in `style-src` and `font-src`.
- Emoji use the device's own emoji font, so nothing extra is downloaded.
- Your own stickers and preferences stay in your browser.

## Development

```bash
pnpm dev         # try the editor at http://localhost:5173, no Ghost needed
pnpm test
pnpm typecheck
pnpm lint
pnpm size        # fails above 300 KB compressed
```

| Folder | What's in it |
|---|---|
| `packages/core` | Editing engine, no interface |
| `packages/ui` | The interface |
| `packages/editor` | The editor itself, for any page: the two above put together |
| `packages/ghost` | Connects it to Ghost and builds the two files |
| `apps/playground` | Page for trying the editor |
| `apps/ghost-test` | Browser tests |
| `docs/ghost-contract.md` | What Ghost expects from an image editor |
