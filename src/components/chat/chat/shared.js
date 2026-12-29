export function createValueSignal(initialValue) {
  let value = initialValue;
  return [() => value, (next) => {
    value = typeof next === 'function' ? next(value) : next;
    return value;
  }];
}

export const CHAT_SEARCH_KEYS = [
  'query',
  'isCacheableSearch',
  'isPublicHashtag',
  'savedReaction',
  'fromPeerId',
  'inputFilter',
  'hashtagType'
];
