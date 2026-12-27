# Browser tests

## Run without Ghost

These use the page in `tests/fixtures/axe-host`. `test:axe` runs all of them except `crop-svg`.

- `axe.spec.ts`: accessibility of every tool, on desktop and phone sizes
- `keyboard-only.spec.ts`: a full edit and save with only a keyboard
- `drawing-tools.spec.ts`: drawing, erasing, undo and flip, checked in the saved picture
- `motion.spec.ts`: the picture glides between tools, and stays still under reduced motion
- `crop-svg.spec.ts`: cropping an SVG
- `redact.spec.ts`: redacted text can't be read in the saved picture
- `editing.spec.ts`: edits stay editable, follow the picture and undo across tools

```bash
pnpm build
pnpm --filter inovus-iris-ghost-test exec playwright install chromium
pnpm --filter inovus-iris-ghost-test test:axe
```

## Need Ghost

`contract`, `transform`, `annotate`, `filter`, `finetune`, `mobile` and `zoom` edit a picture in a real Ghost. **They don't run yet:** their setup types the editor's address into fields that current Ghost has replaced with file uploads. Without `GHOST_ADMIN_EMAIL` and `GHOST_ADMIN_PASSWORD` they are skipped.
