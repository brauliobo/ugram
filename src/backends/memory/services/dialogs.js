import {memoryDialogModel} from '../model/core';
import {buildService, subscribeByPeer} from './helpers';

export function createMemoryDialogsService(store, _events, context) {
  return buildService('dialogs', context, {
    getDialogs: store.getDialogs,
    getDialogIndex: (peerId) => memoryDialogModel.getIndex(store.dialogs.get(peerId)),
    getNext: ({currentPeerId, forward, folderId, visiblePeerIds}) => {
      const visible = visiblePeerIds && new Set(visiblePeerIds);
      const dialogs = store.getOrderedDialogs(folderId)
        .filter(({peerId}) => !visible || peerId === currentPeerId || visible.has(peerId));
      if(!currentPeerId) return forward ? dialogs[0] : undefined;
      const index = dialogs.findIndex(({peerId}) => peerId === currentPeerId);
      if(index !== -1) return dialogs[index + (forward ? 1 : -1)];
    },
    getCachedDialogs: () => [...store.dialogs.values()],
    getDialogOnly: (peerId) => store.dialogs.get(peerId),
    getAnyDialog: (peerId) => store.dialogs.get(peerId),
    getFolderDialogs: (folderId = 0) => store.getOrderedDialogs(folderId),
    getUnreadDialogs: () => [...store.dialogs.values()].filter((d) => d.unreadCount > 0 || d.flags.unreadMark),
    isDialogPinned: (peerId) => Boolean(store.dialogs.get(peerId)?.flags?.pinned),
    isDialogsLoaded: () => true
  }, {
    subscribe: subscribeByPeer(store.dialogSubscribers),
    peek: (peerId) => store.dialogs.get(peerId),
    peekAll: () => Object.fromEntries(store.dialogs)
  });
}
