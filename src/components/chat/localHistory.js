import backend from '@backend';
import {SliceEnd} from '@helpers/slicedArray';
import {historyStoragesStore} from '@stores/historyStorages';

export function readLocalHistorySlice(historyStorage, options = {}) {
  const {addOffset = 0, limit = 40, offsetId} = options;
  if(!historyStorage) return;
  const sliced = historyStorage.searchHistory || historyStorage.history;
  if(!sliced?.sliceMe) {
    if(!sliced?.length) return;
    return {
      count: historyStorage.count ?? sliced.length,
      history: Array.from(sliced).slice(0, limit),
      isEnd: {both: true, bottom: true, top: false},
      offsetIdOffset: 0
    };
  }
  const haveSlice = sliced.sliceMe(offsetId, addOffset, limit);
  if(!haveSlice) return;
  const isEnd = haveSlice.slice.getEnds?.() || {};
  if(!haveSlice.slice.length && (haveSlice.fulfilled & SliceEnd.Both) !== SliceEnd.Both && !isEnd.both && !isEnd.bottom && !isEnd.top) {
    return;
  }
  return {
    count: historyStorage.count,
    history: Array.from(haveSlice.slice),
    isEnd,
    offsetIdOffset: haveSlice.offsetIdOffset
  };
}

export function hasLocalHistoryPaint(historyStorage) {
  const history = historyStorage?.searchHistory || historyStorage?.history;
  return !!(history && history.length);
}

export function readLocalHistoryByKey(key, options) {
  return readLocalHistorySlice(historyStoragesStore.get(key), options);
}

export function readLocalHistoryForRequest(historyStorage, options = {}) {
  const backLimit = options.backLimit || 0;
  return readLocalHistorySlice(historyStorage, {
    addOffset: backLimit ? -backLimit : 0,
    limit: (options.limit || 0) + backLimit,
    offsetId: options.offsetId
  });
}

export function readUnreadFromDialog(dialog, historyStorage) {
  if(!dialog) return {dialog, readMaxId: 0};
  const readMaxId = backend.model.dialog.readInboxMaxId(dialog) || 0;
  const maxId = historyStorage?.maxId || backend.model.dialog.topMessageId(dialog) || 0;
  if((backend.model.dialog.unreadCount(dialog) || 0) > 1 && readMaxId && readMaxId < maxId) {
    return {dialog, readMaxId};
  }
  return {dialog, readMaxId: 0};
}
