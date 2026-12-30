[![Iris: powerful image editing in under 110 KB](docs/images/banner.png)](https://iris.arjunkrishna.dev)

**[Try it in your browser](https://iris.arjunkrishna.dev)** · [Docs](https://iris.arjunkrishna.dev/docs/) · [npm](https://www.npmjs.com/package/iris-editor)

Iris is the powerful, lightweight image editor for the web. It brings nine tools to any page, in under 110 KB and with no dependencies. Named after the Greek goddess of the rainbow.

![The editor with drawings on a photo, and with filters on a phone](docs/images/editor.webp)

## Why Iris

- **Powerful.** Crop, filters, drawing, text, redaction, frames and more in one editor. Move, turn and resize several drawings at once, and undo any step.
- **Light.** Under 110 KB compressed, with every tool in it and no other packages. With a build step the first load is about 71 KB, and each tool follows when it is opened.
- **No edit is final.** Keep the edits as JSON and open them again another day. Each one can still be changed.
- **Quick with big photos.** Heavy work runs in the background, so your page keeps answering.
- **Yours to shape.** Choose the tools, layout, words, icons and colours, or add a tool of your own.
- **At home anywhere.** A function, an HTML element or a React component, on phones and desktops, with fingers, a mouse or only the keyboard. It works in [Ghost](docs/ghost.md) too.
- **Private.** Pictures are edited in the browser, and Iris sends no usage data.

It needs a browser from 2024 or later.

> Versions below 1.0 can change names and options. [What has changed](CHANGELOG.md) says how.

## Nine tools

- **Crop**: drag the handles or the picture, pick a shape, or type exact pixels. It can reach outside the picture to add space around it, or cut out a circle. Rotate, flip, straighten and scale are here too.
- **Filter**: thirteen ready-made looks.
- **Finetune**: brightness, contrast, saturation, exposure, temperature, gamma, clarity and vignette.
- **Redact**: hide parts of a picture with pixels, blur or a solid block, at any angle.
- **Annotate**: freehand, highlighter, eraser, paths, lines, arrows, rectangles, ellipses and text. Move, turn and resize one, or several at once.
- **Frame**: nine borders in any colour, with their own size, offset and corners.
- **Fill**: a colour behind the see-through parts of a picture.
- **Sticker**: emoji, numbered markers, AI-content labels, and your own images.
- **Resize**: set the width, the height or both, up to 8000 pixels a side.

## Add it to your page

### Without a build step

Two files work on any page. Download `iris.js` and `iris.css` from the [latest release](https://github.com/decoded-cipher/iris/releases/latest) and put them beside your page:

```html
<link rel="stylesheet" href="iris.css" />
<script type="module" src="iris.js"></script>

<iris-editor src="photo.jpg" style="height: 600px"></iris-editor>

<script type="module">
  document.querySelector('iris-editor').addEventListener('iris-process', (event) => {
    const picture = event.detail.dest; // the edited picture, as a File
  });
</script>
```

Or load the same two files from jsDelivr, with nothing to download:

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/iris-editor-ghost@0.1/dist/iris.css" />
<script type="module" src="https://cdn.jsdelivr.net/npm/iris-editor-ghost@0.1/dist/iris.js"></script>
```

### With npm

```bash
npm install iris-editor
```

```js
import { openEditor } from 'iris-editor';
import 'iris-editor/styles.css';

const editor = openEditor({
  src: 'photo.jpg',
  container: document.getElementById('editor'),
});
editor.on('process', ({ dest }) => {
  // `dest` is the edited picture, as a File.
});
```

The editor fills the container, so give that a height. It needs at least 320 × 400 pixels, and more is comfortable. A page can hold several editors. Leave `container` out and the editor covers the whole screen until it is saved or closed.

### In React

```jsx
import { IrisEditor } from 'iris-editor/react';
import 'iris-editor/styles.css';

<IrisEditor src="photo.jpg" style={{ height: 600 }} onProcess={({ dest }) => upload(dest)} />;
```

## Guides

- [Open and save pictures](docs/pictures.md): from a device, behind a sign-in, to your server
- [Frameworks](docs/frameworks.md): React, Vue, Svelte, Angular, Alpine, jQuery, and the element itself
- [Options, methods and events](docs/api.md), and saving edits to change them later
- [Your own look, language and tools](docs/customize.md)
- [Ghost](docs/ghost.md)
- [What has changed](CHANGELOG.md)

## Development

You need [Node.js](https://nodejs.org) and [pnpm](https://pnpm.io).

```bash
pnpm install
pnpm dev              # the editor at http://localhost:5173
pnpm build
pnpm test
pnpm typecheck
pnpm lint
pnpm size             # fails above 300 KB compressed
pnpm check:packages   # looks at what each package would contain
```

| Folder | What's in it |
|---|---|
| `packages/core` | Editing engine, no interface |
| `packages/ui` | The interface |
| `packages/editor` | The editor itself, for any page: the two above put together |
| `packages/ghost` | Connects it to Ghost and builds the two files |
| `apps/playground` | The website: a page for trying the editor, and the guides |
| `apps/ghost-test` | Browser tests |
| `docs` | The guides, and what Ghost expects from an image editor |

## Licence

[MIT](LICENSE). Parts come from other open-source projects, listed with their licences in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
