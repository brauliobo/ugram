import {requireHistorySource} from '@/host/runtime';

export const history = Object.freeze({
  peekDialogLists() {
    return requireHistorySource('history.peekDialogLists').peekDialogLists();
  },
  peekMessageFromStorage(storageKey, messageId) {
    return requireHistorySource('history.peekMessageFromStorage').peekMessageFromStorage(storageKey, messageId);
  },
  peekStorageKey(peerId) {
    return requireHistorySource('history.peekStorageKey').peekStorageKey(peerId);
  },
  peekStorageMessages(storageKey) {
    return requireHistorySource('history.peekStorageMessages').peekStorageMessages(storageKey);
  },
  peekStorages() {
    return requireHistorySource('history.peekStorages').peekStorages();
  },
  subscribeDialogLists(listener) {
    return requireHistorySource('history.subscribeDialogLists').subscribeDialogLists(listener);
  },
  subscribeStorages(listener) {
    return requireHistorySource('history.subscribeStorages').subscribeStorages(listener);
  },
  toggleKeySubscription(historyKey, subscribe) {
    return requireHistorySource('history.toggleKeySubscription').toggleKeySubscription(historyKey, subscribe);
  }
});

export default history;
