# Changes

Versions below 1.0 can change names and options.

## 0.1.2: Under 110 KB, with truer colours

30 December 2026

**Smaller and lighter**

- The two files are now under 110 KB together, down from 128 KB, with the same tools and looks.
- The list of all emoji is no longer part of them. It is downloaded when somebody opens it. Without internet, the eight emoji on the Sticker screen still work.
- With the npm package, the first load is about 71 KB instead of 76 KB. The code for saving comes with the first edit.
- Big photos need less memory. After two saves of a 48-megapixel photo it was a third less in Safari's engine.

**Better colours**

- Photos with more vivid colours than usual, as many phones take them, keep those colours when they are saved. This works in Chrome and Safari, except for WebP in Safari.

## 0.1.1: Safer redaction and many fixes

30 December 2026

**Redact hides more**

- Blur and pixels now also hide an area that is only a few pixels large. Before, it was saved as it was.
- A redacted picture never keeps the photo's details, such as where and when it was taken, even when "Remove location and camera details" is off.
- With that setting off, a photo could keep an old thumbnail from before it was cropped. If the thumbnail can't be erased, the photo's details are now left out.

**Also fixed**

- Escape works for feature images and in the settings of Ghost, which keeps the key to itself there. It lets go of what is selected, finishes a text and closes a panel. As before, only the Close button closes the editor in Ghost.
- When you write Japanese or Chinese, Escape now cancels the word you are putting together, not the whole text.
- The picture has the right size, and follows the pointer, in an element that the page scales and in a pop-up that zooms in as it opens.
- A side or corner of the crop that is dragged past the edge of the picture, or over the opposite one, no longer moves the opposite one.
- A pinch that starts on a redaction or a drawing goes on when a finger leaves the picture.
- Less clarity together with low contrast no longer makes light edges dark.
- A text is saved in its own font when the fonts take a few seconds to arrive.
- An SVG with a long list of definitions at its start opens, even when the server doesn't say what it is.
- A picture larger than 8000 pixels can be made smaller step by step.

## 0.1.0: The first release

29 December 2026

This is the first release of Iris, an image editor you can add to any website. People edit their pictures right on your page, on a phone or a desktop, and you get the finished file. All nine tools together are a 128 KB download, and Iris needs no other packages.

It comes as two packages: `iris-editor` for any website, and `iris-editor-ghost` for Ghost.

**The tools**

- **Crop**: cut to a shape or an exact size, rotate, flip and straighten. A crop can also be a circle, or reach outside the picture.
- **Filter**: thirteen ready-made looks.
- **Finetune**: brightness, contrast, temperature, vignette and more.
- **Redact**: hide parts of a picture with pixels, blur or a solid block.
- **Annotate**: draw, highlight, and add lines, arrows, shapes and text. Several drawings can be moved, turned and resized at once.
- **Frame**: nine borders in any colour.
- **Fill**: a colour behind the see-through parts of a picture.
- **Sticker**: emoji, numbered markers, AI-content labels and your own images.
- **Resize**: set an exact width and height.

**On your page**

- Use it as a function, as the `<iris-editor>` element or as a React component.
- Open it over the whole screen or inside a part of your page. It fits itself to the space it has.
- Load, export, undo and redo from code, and hear about every load, change and save.
- Keep the edits of a picture as JSON and open them again another day. Each one can still be changed.
- Take pictures that are dropped on the editor or pasted.
- Big photos don't freeze the page while they are worked on.

**Make it yours**

- Choose the tools and their order, put them on the side you want, and leave out the controls you don't need.
- Change the words, icons, colours, corners and font, in dark and light.
- Decide how Crop and Annotate work, and the format and largest size of the saved file.
- Add tools of your own.
