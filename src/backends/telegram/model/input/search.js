import {SearchFilterKind} from '@backend/model/input.js';

export const FILTER_MAP = Object.freeze({
  [SearchFilterKind.EMPTY]: 'inputMessagesFilterEmpty',
  [SearchFilterKind.PHOTOS]: 'inputMessagesFilterPhotos',
  [SearchFilterKind.VIDEO]: 'inputMessagesFilterVideo',
  [SearchFilterKind.PHOTO_VIDEO]: 'inputMessagesFilterPhotoVideo',
  [SearchFilterKind.DOCUMENT]: 'inputMessagesFilterDocument',
  [SearchFilterKind.URL]: 'inputMessagesFilterUrl',
  [SearchFilterKind.GIF]: 'inputMessagesFilterGif',
  [SearchFilterKind.VOICE]: 'inputMessagesFilterVoice',
  [SearchFilterKind.MUSIC]: 'inputMessagesFilterMusic',
  [SearchFilterKind.CHAT_PHOTOS]: 'inputMessagesFilterChatPhotos',
  [SearchFilterKind.PHONE_CALLS]: 'inputMessagesFilterPhoneCalls',
  [SearchFilterKind.ROUND_VOICE]: 'inputMessagesFilterRoundVoice',
  [SearchFilterKind.PINNED]: 'inputMessagesFilterPinned'
});

export function toTelegramSearchFilter(kind) {
  if(!Object.hasOwn(FILTER_MAP, kind)) {
    throw new Error(`Unknown search filter kind: ${String(kind)}`);
  }
  return FILTER_MAP[kind];
}

export function searchFilter(kind = SearchFilterKind.EMPTY, options) {
  const _ = toTelegramSearchFilter(kind);
  if(kind === SearchFilterKind.PHONE_CALLS && options?.missed) {
    return {_, pFlags: {missed: true}};
  }
  return {_};
}
