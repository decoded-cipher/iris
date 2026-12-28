/**
 * Public entry point for `iris-editor-core` — the package's
 * published API surface. Internal barrel files are forbidden (see
 * AGENTS.md); this root entry IS the published interface and is the
 * one intentional exception. Vite's library build tree-shakes through it.
 */

export {
  type BakeCanvas,
  bakeCanvasToBlob,
  canvasCanEncodeMime,
  createBakeCanvas,
  getBakeContext2D,
} from './canvas/bake-canvas.js';
export { type LoadedImage, loadImage } from './canvas/load-image.js';
export {
  computeViewport,
  IDENTITY_VIEWPORT_TRANSFORM,
  pointDisplayToImage,
  pointImageToDisplay,
  rectDisplayToImage,
  rectImageToDisplay,
  type StageDimensions,
  type Viewport,
  type ViewportTransform,
} from './canvas/viewport.js';
export {
  MAX_ZOOM,
  MIN_ZOOM,
  type PictureMover,
  ViewportController,
  type ViewportControllerListener,
  type ViewportControllerSnapshot,
} from './canvas/viewport-controller.js';
export { EditorError, type EditorErrorCode } from './editor-error.js';
export { isSamePlain, plainCopy } from './edits/plain.js';
export {
  EDITS_VERSION,
  readSavedEdits,
  type SavedCrop,
  type SavedEdits,
  type SavedRegion,
  type SavedShape,
} from './edits/saved-edits.js';
export type { EventListener, Unsubscribe as EventUnsubscribe } from './events/event-bus.js';
export { EventBus } from './events/event-bus.js';

export {
  clampRectInside,
  type Point,
  pointInRect,
  type Rect,
  rectBottom,
  rectCenter,
  rectFromPoints,
  rectRight,
  rectsEqual,
  roundRect,
  type Size,
  translateClampedRect,
} from './geometry/rect.js';
export {
  type EditsOf,
  HISTORY_MAX_ENTRIES,
  History,
  type SessionSnapshot,
  type UndoResult,
} from './history/history.js';
export {
  clampQuality,
  DEFAULT_OUTPUT_STATE,
  ENCODABLE_MIMES,
  type OutputMimeChoice,
  type OutputState,
  setOutputMime,
  setOutputQuality,
  setStripMetadata,
} from './output/state.js';
export {
  canEncodeMime,
  deriveOutputName,
  type EncodeOptions,
  encodeSourceImage,
  resolveOutputMime,
} from './pipeline/encode.js';
export { copyJpegExif } from './pipeline/exif.js';
export { bakePlacement } from './placement/bake.js';
export { type Followed, followPlacement } from './placement/follow.js';
export {
  isOnFrame,
  moveRegion,
  moveShape,
  type Placement,
  type PlacementInput,
  placementOf,
  samePlacement,
} from './placement/placement.js';
export {
  areInFront,
  bringShapesToFront,
  duplicateShapes,
  eraseShapesAlong,
} from './plugins/annotate/arrange.js';
export {
  type AnnotateBakeInput,
  bakeAnnotate,
  loadShapeFonts,
  paintShape,
} from './plugins/annotate/bake.js';
export {
  cssFontString,
  EMOJI_FONT_STACK,
  type FontChoice,
  type FontDef,
  fontDefFor,
  fontStackFor,
  isFontFamily,
  SYSTEM_FONT_STACK,
  TEXT_FONTS,
} from './plugins/annotate/fonts.js';
export {
  ALL_SELECTION_HANDLES,
  boundingBoxOf,
  rectFromHandleDrag,
  type SelectionHandle,
  selectionHandlePositions,
} from './plugins/annotate/geometry.js';
export {
  hitTest,
  PICK_TOLERANCE,
  pickShape,
  touchesRect,
} from './plugins/annotate/hit-test.js';
export {
  centerOf,
  reviseText,
  rotateAbout,
  rotatedCorners,
  rotationOf,
} from './plugins/annotate/rotate.js';
export {
  decimatePoints,
  MIN_SAMPLE_DISTANCE,
  tracePath,
} from './plugins/annotate/smooth.js';
export { type Snapped, snapBox } from './plugins/annotate/snap.js';
export {
  type AnnotateState,
  type AnnotateTool,
  type ArrowEnd,
  type ArrowShape,
  addShape,
  arrowEndsFor,
  assertNever,
  boxLookOf,
  type CreateCenteredShapeContext,
  createCenteredEmoji,
  createCenteredShape,
  createCenteredSticker,
  DEFAULT_FONT_KEY,
  DEFAULT_HIGHLIGHT_COLOR,
  DEFAULT_PALETTE_COLOR,
  DEFAULT_STROKE_WIDTH,
  defaultEmojiSize,
  defaultStylePalette,
  deleteShapes,
  drawingUnit,
  type EllipseShape,
  EMOJI_MAX_SIZE,
  EMOJI_MIN_SIZE,
  type EmojiShape,
  FREEHAND_DEFAULT_STROKE,
  type FreehandShape,
  HIGHLIGHT_ALPHA,
  HIGHLIGHT_DEFAULT_STROKE,
  type HighlightShape,
  initialAnnotateState,
  isKeyboardPlaceableKind,
  isLine,
  KEYBOARD_PLACEABLE_KINDS,
  type KeyboardPlaceableKind,
  type KeyboardPlaceableShape,
  type LineShape,
  mintShapeId,
  normaliseRectExtent,
  normalizeAngle,
  normalizeTextShape,
  type PathShape,
  type RectShape,
  replaceShape,
  replaceShapes,
  type Shape,
  type ShapeKind,
  STICKER_MIN_SIZE,
  type StickerAsset,
  type StickerShape,
  type StylePalette,
  selectedShapeOf,
  selectedShapesOf,
  selectShapes,
  setActiveTool,
  setStyle,
  TEXT_DEFAULT_SHARE,
  TEXT_MIN_SIZE,
  type TextAlign,
  type TextFontStyle,
  type TextFontWeight,
  type TextOutline,
  type TextShadow,
  type TextShape,
  textLookOf,
  toggleShape,
  translateShape,
} from './plugins/annotate/state.js';
export {
  loadStickerImage,
  onStickerImageReady,
  readyStickerImage,
} from './plugins/annotate/sticker-images.js';
export {
  estimateLineWidth,
  layoutTextLines,
  lineOffset,
  type MeasureLine,
  measureTextLine,
  TEXT_LINE_HEIGHT,
  type TextLayout,
  textLines,
} from './plugins/annotate/text-layout.js';
export { boundsOf, reachOf, scaleShapes, turnShape } from './plugins/annotate/transform.js';
export {
  type AspectAnchor,
  applyAspectRatio,
  fitRectToBoundsWithRatio,
} from './plugins/crop/aspect-ratio.js';
export { bakeCrop, type CropBakeInput } from './plugins/crop/bake.js';
export {
  cropBounds,
  MAX_PICTURE_PIXELS,
  MAX_PICTURE_SIDE,
  reachesOutside,
  setCropRoom,
  setCropRound,
} from './plugins/crop/bounds.js';
export {
  type CropGeometry,
  cropScale,
  mirrorCrop,
  openCrop,
  reopenCrop,
  scaleRect,
  setCropScale,
  straightenCrop,
  turnCropLeft,
  zoomCrop,
} from './plugins/crop/geometry.js';
export {
  type CropPreset,
  type CropPresetFilter,
  filterPresets,
  isPresetVisible,
} from './plugins/crop/preset-filter.js';
export {
  type CornerHandle,
  type EdgeHandle,
  type HandleDirection,
  type ResizeOptions,
  resizeRectFromHandle,
} from './plugins/crop/resize.js';
export {
  applyPresetByIndex,
  type CropState,
  type InitialCropStateInput,
  initialCropState,
} from './plugins/crop/state.js';
export { bakeFill, hasSeeThroughParts, paintFill } from './plugins/fill/bake.js';
export type { FillState } from './plugins/fill/state.js';
export { initialFillState, isFillNoOp } from './plugins/fill/state.js';
export {
  FILTER_PRESET_GROUPS,
  FILTER_PRESETS,
  type FilterPreset,
  type FilterPresetId,
  findActivePreset,
  finetuneStatesEqual,
} from './plugins/filter/presets.js';
export { bakeFinetune } from './plugins/finetune/bake.js';
export {
  applyClarity,
  applyFinetuneColor,
  applyFinetuneToImageData,
  boxBlur,
  buildFinetuneLut,
  clarityRadius,
  type RasterImage,
} from './plugins/finetune/math.js';
export {
  DEFAULT_FINETUNE_STATE,
  FINETUNE_KEYS,
  FINETUNE_MAX,
  FINETUNE_MIN,
  FINETUNE_STEP,
  type FinetuneKey,
  type FinetuneState,
  initialFinetuneState,
  isFinetuneNoOp,
  resetAllFinetune,
  resetFinetune,
  setFinetune,
} from './plugins/finetune/state.js';
export { bakeFlip } from './plugins/flip/bake.js';
export {
  type FlipState,
  initialFlipState,
  isFlipNoOp,
  toggleFlip,
} from './plugins/flip/state.js';
export {
  bakeFrame,
  frameInsets,
  frameOutputSize,
  type Insets,
  NO_INSETS,
  paintFrame,
} from './plugins/frame/bake.js';
export {
  DEFAULT_FRAME_STATE,
  FRAME_PRESET_IDS,
  FRAME_PRESETS,
  type FramePreset,
  type FramePresetId,
  type FrameSettings,
  type FrameState,
  findFramePreset,
  frameSettingsOf,
  initialFrameState,
  isFrameNoOp,
  setFrameColor,
  setFramePreset,
  setFrameSetting,
} from './plugins/frame/state.js';
export {
  bakeRedact,
  paintRegion as paintRedactRegion,
  type RedactBakeInput,
  redactedArea,
  redactedCorners,
  replaceInside,
} from './plugins/redact/bake.js';
export {
  addRegion,
  type CreateCenteredRegionContext as CreateCenteredRedactRegionContext,
  createCenteredRegion as createCenteredRedactRegion,
  DEFAULT_REDACT_COLOR,
  DEFAULT_REDACT_MODE,
  deleteRegion as deleteRedactRegion,
  duplicateRegion as duplicateRedactRegion,
  findRegion as findRedactRegion,
  type InitialRedactStateInput,
  initialRedactState,
  mintRegionId,
  normaliseRegionExtent as normaliseRedactExtent,
  REDACT_MODES,
  type RedactMode,
  type RedactRegion,
  type RedactState,
  replaceRegion as replaceRedactRegion,
  selectedRegionOf as selectedRedactRegionOf,
  selectRegion as selectRedactRegion,
  setCurrentColor as setRedactCurrentColor,
  setCurrentMode as setRedactCurrentMode,
  setRegionColor as setRedactRegionColor,
  setRegionMode as setRedactRegionMode,
} from './plugins/redact/state.js';
export { bakeResize, shrinkToFit } from './plugins/resize/bake.js';
export {
  clearSide as clearResizeSide,
  effectivePercent,
  initialResizeState,
  isResizeNoOp,
  MAX_DIMENSION as RESIZE_MAX_DIMENSION,
  MIN_DIMENSION as RESIZE_MIN_DIMENSION,
  type ResizeState,
  resolveOutputSize,
  setHeightPx,
  setLockAspect,
  setPercent,
  setWidthPx,
} from './plugins/resize/state.js';
export { bakeRotate } from './plugins/rotate/bake.js';
export { largestInscribedRect } from './plugins/rotate/inscribe.js';
export { rotatedOutputSize } from './plugins/rotate/output-size.js';
export {
  effectiveAngleDeg,
  FREE_ANGLE_MAX,
  FREE_ANGLE_MIN,
  FREE_ANGLE_STEP,
  initialRotateState,
  isRotateNoOp,
  type RotateState,
  rotateClockwise,
  rotateCounterClockwise,
  setFreeAngle,
} from './plugins/rotate/state.js';
export type {
  CustomId,
  EditorEvents,
  EditPlugin,
  LaterEdits,
  MountTool,
  SourceImage,
  UtilityContext,
  UtilityHandle,
  UtilityId,
  UtilityPlugin,
} from './plugins/utility.js';
export { createStore, type Store, type StoreListener } from './state/store.js';
