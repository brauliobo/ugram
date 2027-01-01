const STORAGE_KEY_PREFIX = 'memory:';

export function peerIdFromStorageKey(storageKey) {
  if(typeof storageKey !== 'string' || !storageKey.startsWith(STORAGE_KEY_PREFIX)) {
    throw new Error(`Invalid memory storageKey: ${String(storageKey)}`);
  }
  const peerId = Number(storageKey.slice(STORAGE_KEY_PREFIX.length));
  if(!Number.isFinite(peerId) || !peerId) {
    throw new Error(`Invalid memory storageKey peerId: ${storageKey}`);
  }
  return peerId;
}

export function createMemoryHistorySource(store) {
  return {
    peekStorageKey: (peerId) => `${STORAGE_KEY_PREFIX}${peerId}`,
    peekStorages: () => store.messagesByPeer,
    peekMessageFromStorage: (storageKey, messageId) => {
      return storageKey ? store.getMessagesMap(peerIdFromStorageKey(storageKey)).get(messageId) : undefined;
    },
    peekStorageMessages: (storageKey) => {
      return storageKey ? store.getMessagesMap(peerIdFromStorageKey(storageKey)) : undefined;
    },
    subscribeStorages: (listener) => {
      store.historySubscribers.add(listener);
      return () => store.historySubscribers.delete(listener);
    },
    peekDialogLists: () => Object.freeze({0: store.getOrderedDialogs(0)}),
    subscribeDialogLists: (listener) => {
      store.dialogSubscribers.add(listener);
      return () => store.dialogSubscribers.delete(listener);
    },
    toggleKeySubscription: () => {}
  };
}
