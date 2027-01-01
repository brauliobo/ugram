import {buildService, subscribeByPeer} from './helpers';

export function createMemoryDialogsService(store, _events, context) {
  return buildService('dialogs', context, {
    list: store.getDialogs,
    get: ({peerId}) => store.dialogs.get(peerId),
    getNext: ({currentPeerId, forward, folderId, visiblePeerIds}) => {
      const visible = visiblePeerIds && new Set(visiblePeerIds);
      const dialogs = store.getOrderedDialogs(folderId)
        .filter(({peerId}) => !visible || peerId === currentPeerId || visible.has(peerId));
      if(!currentPeerId) return forward ? dialogs[0] : undefined;
      const index = dialogs.findIndex(({peerId}) => peerId === currentPeerId);
      if(index !== -1) return dialogs[index + (forward ? 1 : -1)];
    }
  }, {
    subscribe: subscribeByPeer(store.dialogSubscribers),
    peek: (peerId) => store.dialogs.get(peerId),
    peekAll: () => Object.fromEntries(store.dialogs)
  });
}
