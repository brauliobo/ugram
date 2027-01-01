import {historyKey, searchKey} from '@/backends/shared/messages/historyKeys';

export default function getHistoryStorageKey(options) {
  return historyKey(options, getSearchStorageFilterKey(options));
}

export function getSearchStorageFilterKey(options) {
  const {inputFilter, savedReaction} = options;
  const filter = inputFilter?._ ?? (savedReaction && 'inputMessagesFilterEmpty');
  return searchKey(options, filter, savedReaction?.map((reaction) => reaction.document_id || reaction.emoticon));
}
