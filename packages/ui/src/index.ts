export { glidePicture, pictureOnPage } from './canvas/motion.js';
export { stagePadding } from './canvas/preview-canvas.js';
export { attachStageGestures, type StageGestureHandle } from './canvas/stage-gestures.js';
export {
  type CheatsheetHandle,
  type OpenCheatsheetOptions,
  openCheatsheet,
} from './cheatsheet/modal.js';
export type { AnnotateOptions, ChoiceOptions, CropOptions, LayoutOptions } from './choices.js';
export {
  buildUtilityNav,
  setActiveUtilityButton,
  type UtilityNavElements,
  type UtilityNavEntry,
} from './dom/build-util-nav.js';
export {
  type FocusTrapHandle,
  type InstallFocusTrapOptions,
  installFocusTrap,
} from './dom/focus-trap.js';
export { isComposing, ownsKey, pauseKeys } from './dom/key-owner.js';
export { layoutSize } from './dom/layout-box.js';
export {
  type NestedModalHandle,
  type NestedModalOptions,
  openNestedModal,
} from './dom/nested-modal.js';
export type { EditorText } from './english.js';
export { ERROR_TEXT, explain } from './errors.js';
export { type IconName, icon, iconHtml } from './icons.js';
export {
  KEYBOARD_SHORTCUTS,
  type KeyboardShortcut,
  type KeyboardShortcutContext,
} from './keyboard-shortcuts.js';
export { createKit, type EditorPart, fillIn, type Kit, type KitOptions } from './kit.js';
export { prepareTextFonts } from './plugins/annotate/fonts-loader.js';
export type { AnnotatePluginOptions } from './plugins/annotate/plugin.js';
export { createAnnotatePlugin } from './plugins/annotate/plugin.js';
export type { CropPluginOptions } from './plugins/crop/plugin.js';
export { createCropPlugin } from './plugins/crop/plugin.js';
export type { CustomTool, ToolControls } from './plugins/custom/custom-tool.js';
export {
  type CustomPlugin,
  type CustomPluginOptions,
  createCustomPlugin,
} from './plugins/custom/plugin.js';
export type { FillPluginOptions } from './plugins/fill/plugin.js';
export { createFillPlugin } from './plugins/fill/plugin.js';
export type { FilterPluginOptions } from './plugins/filter/plugin.js';
export { createFilterPlugin } from './plugins/filter/plugin.js';
export type { FinetunePluginOptions } from './plugins/finetune/plugin.js';
export { createFinetunePlugin } from './plugins/finetune/plugin.js';
export { createFlipPlugin } from './plugins/flip/plugin.js';
export type { FramePluginOptions } from './plugins/frame/plugin.js';
export { createFramePlugin } from './plugins/frame/plugin.js';
export type { RedactPluginOptions } from './plugins/redact/plugin.js';
export { createRedactPlugin } from './plugins/redact/plugin.js';
export type { ResizePluginOptions } from './plugins/resize/plugin.js';
export { createResizePlugin } from './plugins/resize/plugin.js';
export { createRotatePlugin } from './plugins/rotate/plugin.js';
export type { StickerPluginOptions } from './plugins/sticker/plugin.js';
export { createStickerPlugin } from './plugins/sticker/plugin.js';
export type { KeyValueStorage } from './preferences/key-value.js';
export {
  DEFAULT_PREFERENCES,
  type IrisPreferences,
  loadPreferences,
  savePreferences,
} from './preferences/storage.js';
export { type OpenSettingsOptions, openSettings, type SettingsHandle } from './settings/panel.js';
export type { ShellHandle, ShellOptions } from './shell.js';
export { mountShell } from './shell.js';
export { EDITOR_TEXT, TOOL_NAMES } from './text.js';
