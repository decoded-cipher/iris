# Changes

Versions below 1.0 can change names and options.

## 0.1.0

29 December 2026

The first version for any web page: nine tools in 128 KB, with no dependencies.

**On any page**

- Iris is no longer only for Ghost. Install it with `npm install iris-editor`, or download two files. Use it as a function, as the `<iris-editor>` element or as a React component.
- It opens over the whole screen or inside an element of your page, and fits itself to the space it has.
- Load, export, undo and redo from code, and hear about every load, change and save.
- Keep the edits of a picture as JSON and open them again another day. Each one can still be changed.
- Leave out what you don't need: the top bar, the tool list, or single controls of a tool.
- Put the tools, the buttons and the controls on the side you want.
- Choose how Crop and Annotate work: what a drag moves, how the corners look, and whether drawings snap to each other.
- Take pictures that are dropped on the editor or pasted.
- Choose the tools and their order, the words, icons, colours, corners and font, and the format and largest size of the saved file.
- Add tools of your own.
- With a build step, the code of a tool loads when it is first opened.

**Tools**

- **New look** for every tool, in dark and light.
- **Crop** can reach outside the picture, or cut out a circle. Drag anywhere beside the crop to move the picture, or give it a flick, and zoom it inside the frame with the wheel or two fingers.
- **Fill** is new: a colour behind the see-through parts of a picture.
- **Annotate**: a colour pop-up with opacity, texts with shadow, outline and background, more line ends, and an exact angle. Select, move, turn and scale several drawings at once.
- **Sticker**: quick emoji and numbered markers.
- **Filter** has thirteen looks, **Finetune** has temperature and vignette, **Frame** has nine borders, and areas in **Redact** can be turned.
- Drawings turn and mirror with the picture.
- Big photos no longer freeze the page while they are worked on.

If you have the alpha in Ghost, replace both files: the script and the styles belong together.

## 0.1.0-alpha.1

28 December 2026

The first test version, for Ghost only: crop, rotate and flip, filters, finetune, redact, annotate, frames, stickers and resize, with undo, redo and revert.
