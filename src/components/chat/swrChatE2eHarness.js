import {createDialogsStore} from '@stores/dialogs';
import {readChatChromeSnapshot, subscribeChatChrome} from '@components/chat/chatChrome';
import {hasLocalHistoryPaint, readLocalHistoryForRequest, readUnreadFromDialog} from '@components/chat/localHistory';

export function createSwrChatHarness(seed = {}) {
  const dialogs = createDialogsStore();
  const peers = seed.peers || {};
  const fullPeers = seed.fullPeers || {};
  const scheduled = seed.scheduled || {};
  const privacy = seed.privacy;
  const appConfig = seed.appConfig || {};
  for(const dialog of Object.values(seed.dialogs || {})) {
    dialogs.reconcileDialog(dialog.peerId, dialog);
  }

  const dependencies = {
    getAppConfig: () => appConfig,
    getDialog: (peerId) => dialogs.getDialog(peerId),
    getFullPeer: (peerId) => fullPeers[peerId],
    getPeer: (peerId) => peers[peerId],
    getPrivacy: () => privacy,
    getScheduled: (peerId) => scheduled[peerId]
  };

  return {
    dialogs,
    paintChrome: (peerId) => readChatChromeSnapshot(peerId, dependencies),
    paintDialogs: (filterId, limit) => dialogs.getFolderDialogs(filterId, limit),
    paintHistory: (storage, options) => ({
      cached: hasLocalHistoryPaint(storage),
      slice: readLocalHistoryForRequest(storage, options)
    }),
    paintUnread: (peerId, historyStorage) => readUnreadFromDialog(dialogs.getDialog(peerId), historyStorage),
    subscribeChrome: (peerId, listener) => subscribeChatChrome(peerId, listener, {
      getDialogAccessor: () => dialogs.getDialogAccessor(peerId),
      getFullPeerAccessor: () => ({subscribe: () => () => {}}),
      getPeerAccessor: () => ({subscribe: () => () => {}}),
      getPrivacyAccessor: () => ({subscribe: () => () => {}}),
      getScheduledAccessor: () => ({subscribe: () => () => {}})
    })
  };
}

export function seedSwrChatFixture() {
  return {
    appConfig: {},
    dialogs: {
      101: {_: 'dialog', folder_id: 0, index_0: 20, peerId: 101, read_inbox_max_id: 8, top_message: 12, unread_count: 4, ttl_period: 3600, notify_settings: {_: 'peerNotifySettings', silent: true}},
      102: {_: 'dialog', folder_id: 0, index_0: 10, peerId: 102, unread_count: 0, notify_settings: {_: 'peerNotifySettings'}}
    },
    fullPeers: {
      101: {_: 'userFull', about: 'bio', ttl_period: 1800}
    },
    peers: {
      101: {_: 'user', first_name: 'Ada', id: 101, pFlags: {}},
      102: {_: 'channel', id: 102, pFlags: {megagroup: true}, title: 'Group'}
    },
    privacy: {disallowed_stargifts: {}},
    scheduled: {101: [7, 8]}
  };
}
