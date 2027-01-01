export function createMemoryHistorySource(providerOrStore) {
  const store = providerOrStore.store || providerOrStore;

  const peekMessageFromStorage = (storage, mid) => {
    if(storage?.get) {
      return storage.get(mid);
    }
    for(const map of store.messagesByPeer.values()) {
      if(map.has(mid)) {
        return map.get(mid);
      }
    }
    return undefined;
  };

  return {
    peekStorageKey: (peerId) => `memory:${peerId}`,
    peekStorages: () => store.messagesByPeer,
    peekMessageFromStorage,
    peekStorageMessages: (storageKey) => {
      const peerId = Number(String(storageKey || '').replace(/^memory:/, ''));
      return store.getMessagesMap(peerId);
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
