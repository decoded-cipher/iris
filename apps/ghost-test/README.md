# Browser tests

## Run without Ghost

These use the page in `tests/fixtures/axe-host`. `test:axe` runs all of them except `crop-svg`.

Every tool:

- `axe`: accessibility of every tool, on desktop and phone sizes
- `keyboard-only`: a full edit and save with only a keyboard
- `editing`: edits stay editable, follow the picture and undo across tools
- `reopen`: edits kept as JSON make the same picture again
- `threads`: slow work gives the same file in the background and in the page
- `picture-around`, `motion`: what shows around the crop, and how the picture glides
- `lists`, `strips`: the lists of choices, and the rows that scroll

One tool:

- `crop-outside`, `crop-wheel`, `crop-svg`: crops past the picture or round, the wheel, and an SVG
- `drawing-tools`, `several`: drawing and erasing, and several drawings at once
- `redact`: what is redacted can't be seen in the saved picture

What a page can do:

- `embed`, `element`, `react`: inside a page, as `<iris-editor>` and as `<IrisEditor>`
- `api`, `options`, `choices`, `language`, `custom-tools`: calls, options, layout, words and own tools
- `incoming`: dropped and pasted pictures
- `on-demand`: which code is downloaded, and when

```bash
pnpm build
pnpm --filter iris-editor-ghost-test exec playwright install chromium
pnpm --filter iris-editor-ghost-test test:axe
```

## Need Ghost

`contract`, `transform`, `annotate`, `filter`, `finetune`, `mobile` and `zoom` edit a picture in a real Ghost. **They don't run yet:** their setup types the editor's address into fields that current Ghost has replaced with file uploads. Without `GHOST_ADMIN_EMAIL` and `GHOST_ADMIN_PASSWORD` they are skipped.
