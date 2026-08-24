import type {StickerSet} from '@layer';
import type {LangPackKey} from '@lib/langPack';
import type {StateSettings} from '@config/state';

export type StickerSuggestion = StateSettings['stickers']['suggest'];

export type StickersAndEmojiSettings = Pick<StateSettings, 'stickers' | 'emoji'>;

export type StickersAndEmojiSettingPath =
  | readonly ['stickers', 'suggest']
  | readonly ['stickers', 'loop']
  | readonly ['stickers', 'dynamicPackOrder']
  | readonly ['emoji', 'suggest']
  | readonly ['emoji', 'big'];

export const STICKER_SUGGESTION_LABELS: Record<StickerSuggestion, LangPackKey> = {
  all: 'SuggestStickersAll',
  installed: 'SuggestStickersInstalled',
  none: 'SuggestStickersNone'
};

export function updateStickersAndEmojiSettings(
  settings: StickersAndEmojiSettings,
  path: StickersAndEmojiSettingPath,
  value: StickerSuggestion | boolean
): StickersAndEmojiSettings {
  const next = structuredClone(settings);

  if(path[0] === 'stickers') {
    if(path[1] === 'suggest') {
      next.stickers.suggest = value as StickerSuggestion;
    } else if(path[1] === 'loop') {
      next.stickers.loop = value as boolean;
    } else {
      next.stickers.dynamicPackOrder = value as boolean;
    }
  } else if(path[1] === 'suggest') {
    next.emoji.suggest = value as boolean;
  } else {
    next.emoji.big = value as boolean;
  }

  return next;
}

export function upsertStickerSet(
  sets: readonly StickerSet.stickerSet[],
  stickerSet: StickerSet.stickerSet,
  prepend = false
) {
  const withoutSet = sets.filter((set) => String(set.id) !== String(stickerSet.id));
  return prepend ? [stickerSet, ...withoutSet] : [...withoutSet, stickerSet];
}

export function removeStickerSet(
  sets: readonly StickerSet.stickerSet[],
  stickerSetId: StickerSet.stickerSet['id']
) {
  return sets.filter((set) => String(set.id) !== String(stickerSetId));
}

export function applyStickerSetOrder(
  sets: readonly StickerSet.stickerSet[],
  order: readonly StickerSet.stickerSet['id'][]
) {
  const byId = new Map(sets.map((set) => [String(set.id), set]));
  const ordered = order.map((id) => byId.get(String(id))).filter((set): set is StickerSet.stickerSet => !!set);
  const orderedIds = new Set(ordered.map((set) => String(set.id)));
  const remaining = sets.filter((set) => !orderedIds.has(String(set.id)));
  return [...ordered, ...remaining];
}

export function moveStickerSetToTop(
  sets: readonly StickerSet.stickerSet[],
  stickerSetId: StickerSet.stickerSet['id']
) {
  const stickerSet = sets.find((set) => String(set.id) === String(stickerSetId));
  if(!stickerSet) return sets.slice();

  return upsertStickerSet(removeStickerSet(sets, stickerSetId), stickerSet, true);
}
