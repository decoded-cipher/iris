# Your own look, language and tools

These are all [options](api.md) of the editor. In React they are properties of `<IrisEditor>`, and `<iris-editor>` takes them in `options`.

## Your own look and language

```js
openEditor({
  src: 'photo.jpg',
  tools: ['crop', 'filter', 'annotate'], // only these, in this order
  text: { editor: { save: 'Fertig' }, tools: { crop: 'Zuschneiden' } },
  icons: { crop: '<svg viewBox="0 0 24 24">…</svg>' },
  theme: 'auto', // follows the system; or 'dark' or 'light'
  output: { format: 'image/webp', maxWidth: 2000 },
});
```

- **Text.** `ENGLISH` from `iris-editor/english` holds every word of the editor, to start a translation from. Without a build step it is `window.iris.english`. What you leave out stays English. Keep the parts in curly brackets, such as `{name}`: the editor fills them in.
- **Icons.** Each is an `<svg>` as text, by its name in [`icons.ts`](../packages/ui/src/icons.ts). `currentColor` in it follows the theme. It goes on the page as it is, so never use one that a user sent you.
- **Files.** `output` says [how pictures are saved](api.md#how-pictures-are-saved). A picture over the largest size is made smaller only as it is saved, so Resize still shows its full size.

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

## Fewer controls

`tools` says which tools there are, and `hide` leaves out parts of the rest:

```js
openEditor({ src: 'photo.jpg', hide: ['cropShape', 'flipVertical', 'scale'] });
```

| Part | What goes |
|---|---|
| `topBar` | Undo, zoom, Settings and the Done button. The keyboard still undoes; save with [`export()`](api.md#methods) from a button of your own |
| `toolList` | The list of tools. The editor stays on the first one, or on `tool` |
| `cropShape`, `flipVertical` | These buttons above the picture in Crop |
| `cropHandles` | The corners and edges to drag in Crop. The picture can still be moved and zoomed under the frame |
| `rotation`, `scale` | These dials under the picture in Crop |
| `select` | The Select tool in Annotate. Drawings can still be selected with the other tools |
| `upload` | The button in Sticker that adds a picture of the user's own |

## Where things go

```js
openEditor({
  src: 'photo.jpg',
  layout: { direction: 'horizontal', toolColumn: 'right', bar: 'bottom' },
});
```

| In `layout` | Values, the usual one first |
|---|---|
| `direction` | `auto`, `horizontal` for the tools in a column beside the picture, `vertical` for a row. `auto` picks the one that suits the shape of the editor |
| `toolColumn` | `left`, `right` |
| `toolRow` | `bottom`, `top` |
| `bar` | `top`, `bottom`: undo, zoom, Settings and Done |
| `controls` | `bottom`, `top`: the controls of the open tool |
| `controlTabs` | `below`, `above`: the buttons that choose what the controls are for |

Two more options are for the whole editor:

- `animations` is `auto`, `always` or `never`. `auto` follows the system.
- `upscale: false` shows a small picture at its own size. Otherwise it is as large as the editor allows.

## How the tools work

```js
openEditor({
  src: 'photo.jpg',
  crop: { drag: 'frame', corners: 'hook', size: true },
  annotate: { snap: true, viewTool: true },
});
```

| In `crop` | What it does |
|---|---|
| `drag` | With `'picture'`, the default, the picture moves under the frame, which stays in the middle. With `'frame'`, all of the picture stays in view and the frame moves |
| `corners` | `'circle'`, the default, `'hook'` or `'invisible'`. Invisible ones can still be dragged |
| `size` | `true` shows the size of the crop, in pixels |
| `boundary` | `true` adds a button that lets the crop reach past the picture. Otherwise it is a switch in the list of shapes |
| `autoCenter` | `true` brings the crop back to the middle after a drag |

| In `annotate` | What it does |
|---|---|
| `addOnSelect` | `true` puts a shape or text on the picture as soon as its tool is chosen |
| `viewTool` | `true` adds a tool that moves the picture while it is zoomed |
| `clickToAddText` | `false` adds a text with a drag, not with a click |
| `snap` | `true` makes drawings stick to the edges and middles of others while they are moved, with a line where they meet |

## Dropped and pasted pictures

```js
const editor = openEditor({ src: 'photo.jpg', drop: true, paste: true });

editor.on('load', ({ file }) => {
  if (file) console.log('Now open:', file.name);
});
```

In Annotate and Sticker the picture becomes a sticker. In the other tools it is opened in place of the one before, after a question if there are edits. `load` then has the picture as `file`: keep it if you save edits, as they belong to it.

On `<iris-editor>` both are attributes too: `<iris-editor src="photo.jpg" drop paste>`.

## Your own parts

These options take the place of what the editor uses by itself:

| Option | Instead of | Give it |
|---|---|---|
| `confirm` | The browser's question before edits are lost | A function that gets the question and returns true or false, or a promise of it. Show it above an editor that covers the screen |
| `fetch` | `window.fetch` for a picture's address | A function like it, for [pictures behind a sign-in](pictures.md#pictures-behind-a-sign-in) for example |
| `storage` | `localStorage` for settings and stickers | An object with `getItem`, `setItem` and `removeItem`, which answer at once and not with a promise, or `null` to keep nothing |
| `fonts` | The built-in text fonts | A list such as `[{ label: 'Acme', family: '"Acme Sans", sans-serif' }]`. Load the fonts in your page. An empty list leaves only the system font |

## Your own tools

A page can add tools to the editor. One draws on the picture, and gets a panel for its controls. This one writes a line at the bottom:

```js
const caption = {
  id: 'caption',
  label: 'Caption',
  icon: `<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
    <path d="M4 18h16M4 13h10" />
  </svg>`,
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

openEditor({ src: 'photo.jpg', customTools: [caption] });
```

`set` changes the state and draws again, and `commit` makes the changes one step to undo. `paint` draws both what is on the screen and the saved picture, always in the picture's own pixels. The rest works by itself: undo, revert, and saving the edits.

- The `id` is kept in saved edits, so don't change it later. If you give `tools` too, put the `id` in it.
- `open` runs each time the tool is opened, and again after an undo. It also gets `picture`, the size of the picture, and `announce(message)` to tell screen readers something. If it returns a function, that runs when the tool closes.
- The state has to be plain data that JSON can hold.
- If `paint` needs an image or a font, load it in `prepare(state)` and return a promise. The editor waits for it. An image from another site needs its permission (CORS), or the picture can't be saved.
- Give the tool to every editor that opens its edits. Without it the picture isn't opened, as the drawing would be missing.
- Edits can come from anywhere. `read(saved)` lets the tool check its state first.
- These tools draw over all other edits, and only Resize comes after them. They can't change the pixels under them, and get no presses on the picture.
