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

export function searchFilter(kind = SearchFilterKind.EMPTY, options) {
  const _ = FILTER_MAP[kind];
  if(!_) {
    throw new Error(`Unknown search filter kind: ${kind}`);
  }
  if(kind === SearchFilterKind.PHONE_CALLS && options?.missed) {
    return {_, pFlags: {missed: true}};
  }
  return {_};
}

const VALID_FILTER_NAMES = new Set(Object.values(FILTER_MAP));

export function searchFilterFromName(name) {
  if(!name) {
    return {_: 'inputMessagesFilterEmpty'};
  }
  if(FILTER_MAP[name]) {
    return {_: FILTER_MAP[name]};
  }
  if(VALID_FILTER_NAMES.has(name)) {
    return {_: name};
  }
  return {_: 'inputMessagesFilterEmpty'};
}
