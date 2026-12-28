# Iris

A light image editor for any web page. Use it as a function, as an HTML element or as a React component. It works in [Ghost](docs/ghost.md) too.

Named after the Greek goddess of the rainbow.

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

Every edit stays changeable until you save. It also has undo, redo and revert, works with only a keyboard, fits phones, and can save as a different format or quality. It's about 127 KB compressed, or less with a build step, where the code of a tool loads when it is first opened. It sends no usage data.

## Try it

You need [Node.js](https://nodejs.org) and [pnpm](https://pnpm.io).

```bash
pnpm install
pnpm dev         # the editor at http://localhost:5173
```

## Add it to your page

### Without a build step

Two files work on any page. Make them with [Node.js](https://nodejs.org) and [pnpm](https://pnpm.io):

```bash
git clone https://github.com/decoded-cipher/iris.git
cd iris
pnpm install
pnpm build
```

They are `iris.js` and `iris.css`, in `packages/ghost/dist`. Put them beside your page:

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

### With npm

The packages aren't on npm yet. Until they are, build Iris as above, pack them yourself and install the files:

```bash
pnpm --filter "./packages/*" exec pnpm pack --pack-destination /tmp/iris
```

```bash
# in your project
npm install /tmp/iris/iris-editor-core-*.tgz /tmp/iris/iris-editor-ui-*.tgz /tmp/iris/iris-editor-0*.tgz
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

- [Frameworks](docs/frameworks.md): React, Vue, Svelte, Angular, Alpine, jQuery, and the element itself
- [Options, methods and events](docs/api.md), and saving edits to change them later
- [Your own look, language and tools](docs/customize.md)
- [Ghost](docs/ghost.md)
- [What has changed](CHANGELOG.md)

## Development

```bash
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
