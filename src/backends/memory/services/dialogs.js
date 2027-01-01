import {buildService} from './helpers';

export function createMemoryDialogsService(store, _events, context) {
  return buildService('dialogs', context, {
    getDialogs: ({folderId = 0, limit = 50} = {}) => {
      const dialogs = store.getOrderedDialogs(folderId).slice(0, limit);
      return {dialogs, isEnd: true, count: dialogs.length};
    },
    getCachedDialogs: () => [...store.dialogs.values()],
    getDialogOnly: (peerId) => store.dialogs.get(peerId),
    getAnyDialog: (peerId) => store.dialogs.get(peerId),
    getFolderDialogs: (folderId = 0) => store.getOrderedDialogs(folderId),
    getUnreadDialogs: () => [...store.dialogs.values()].filter((d) => d.unreadCount > 0 || d.flags.unreadMark),
    isDialogPinned: (peerId) => Boolean(store.dialogs.get(peerId)?.flags?.pinned),
    isDialogsLoaded: () => true,
    subscribe: (listener) => {
      store.dialogSubscribers.add(listener);
      return () => store.dialogSubscribers.delete(listener);
    }
  }, {
    peek: (peerId) => store.dialogs.get(peerId),
    peekAll: () => [...store.dialogs.values()]
  });
}
