import type {
  EditorEvents,
  EventBus,
  SourceImage,
  UtilityContext,
  ViewportController,
} from 'iris-editor-core';
import { laterEdits } from './later-edits.js';
import type { ScreenId } from './screens.js';
import type { Session } from './session.js';

/** What a tool gets when its screen opens. */
export function contextFor(
  session: Session,
  id: ScreenId,
  source: SourceImage,
  shared: { readonly bus: EventBus<EditorEvents>; readonly viewport: ViewportController },
): UtilityContext {
  const { fill, filter, finetune, flip, rotate } = session.tools;
  const later = laterEdits(session, id);
  return {
    source,
    ...shared,
    ...(later ? { later } : {}),
    ...(id === 'crop'
      ? { geometry: { flip: flip.store, rotate: rotate.store, fill: fill.store } }
      : {}),
    ...(id === 'filter' ? { tones: { before: [], after: [finetune.store.get()] } } : {}),
    ...(id === 'finetune' ? { tones: { before: [filter.store.get()], after: [] } } : {}),
  };
}
