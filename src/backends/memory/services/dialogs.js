import {BACKEND_EVENTS} from '@backend/contract/events';
import {buildService, subscribeByPeer} from './helpers';
import {readMemoryHistory} from './readHistory';

export function createMemoryDialogsService(store, events, context) {
  function patchFlags(peerId, patch) {
    const flags = {...store.dialogs.get(peerId).flags, ...patch};
    const dialog = store.ensureDialog(peerId, {flags});
    events.dispatch(BACKEND_EVENTS.DIALOGS_MULTIUPDATE, new Map([[peerId, {dialog}]]));
    return dialog;
  }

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
    },
    setMute: ({peerId, muted, muteUntil}) => {
      store.mutedUntil.set(peerId, muted ? muteUntil ?? Infinity : 0);
      const dialog = store.ensureDialog(peerId, {notifyMuted: store.isPeerMuted(peerId)});
      events.dispatch(BACKEND_EVENTS.DIALOG_NOTIFY_SETTINGS, dialog);
    },
    setPinned: ({peerId, pinned}) => patchFlags(peerId, {pinned}),
    setUnreadMark: ({peerId, unread}) => {
      if(!unread) return readMemoryHistory(store, events, peerId);
      const dialog = patchFlags(peerId, {unreadMark: true});
      events.dispatch(BACKEND_EVENTS.DIALOG_UNREAD, {dialog});
    }
  }, {
    subscribe: subscribeByPeer(store.dialogSubscribers),
    peek: (peerId) => store.dialogs.get(peerId),
    peekAll: () => Object.fromEntries(store.dialogs)
  });
}
