import {buildService} from './helpers';
import {memoryDialogIndex} from '../entities';

export function createMemoryDialogsService(store, _events, context) {
  const listDialogs = (folderId = 0) => [...store.dialogs.values()]
    .filter((d) => d.folderId === folderId)
    .sort((a, b) => memoryDialogIndex(b) - memoryDialogIndex(a));

  return buildService('dialogs', context, {
    getDialogs: ({folderId = 0, limit = 50} = {}) => {
      const dialogs = listDialogs(folderId).slice(0, limit);
      return {dialogs, isEnd: true, count: dialogs.length};
    },
    getCachedDialogs: () => [...store.dialogs.values()],
    getDialogOnly: (peerId) => store.dialogs.get(peerId),
    getAnyDialog: (peerId) => store.dialogs.get(peerId),
    getFolderDialogs: (folderId = 0) => listDialogs(folderId),
    getFolderUnreadCount: (folderId = 0) => {
      const list = listDialogs(folderId);
      const unreadCount = list.reduce((sum, d) => sum + d.unreadCount, 0);
      return {unreadCount, unreadUnmutedCount: list.filter((d) => !d.notifyMuted).reduce((sum, d) => sum + d.unreadCount, 0)};
    },
    getUnreadDialogs: () => [...store.dialogs.values()].filter((d) => d.unreadCount > 0 || d.flags.unreadMark),
    isDialogPinned: (peerId) => Boolean(store.dialogs.get(peerId)?.flags?.pinned),
    isDialogsLoaded: () => true,
    subscribeDialogs: (listener) => {
      store.dialogSubscribers.add(listener);
      return () => store.dialogSubscribers.delete(listener);
    },
    subscribeDialogLists: (listener) => {
      store.dialogSubscribers.add(listener);
      return () => store.dialogSubscribers.delete(listener);
    }
  }, {
    peekDialog: (peerId) => store.dialogs.get(peerId),
    peekAllDialogs: () => [...store.dialogs.values()],
    peekDialogLists: () => Object.freeze({0: listDialogs(0)}),
    peekForumTopic: () => undefined
  });
}
