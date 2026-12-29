import getPeerIdsFromMessage from '@appManagers/utils/messages/getPeerIdsFromMessage';
import {isDialog, isSavedDialog} from '@appManagers/utils/dialogs/isDialog';
import MTProtoMessagePort from '@lib/mainWorker/mainMessagePort';
import {
  deleteDialogSnapshot,
  persistDialogSnapshot,
  persistMessagesSnapshot
} from '@/ugram/storage/localCacheHydrator';
import {getStorageAccountNumber} from '@lib/storages/dialogs/shared';

function flushMirroredQueue(storage, pendingProp, scheduledProp, mirrorName) {
  storage[scheduledProp] = false;
  const pending = storage[pendingProp];
  if(!pending || !pending.size) {
    return;
  }
  const messagePort = MTProtoMessagePort.getInstance();
  if(!messagePort) {
    pending.clear();
    return;
  }
  const accountNumber = storage.getAccountNumber();
  if(pending.size === 1) {
    const [[key, value]] = pending.entries();
    pending.clear();
    messagePort.invokeVoid('mirror', {
      accountNumber,
      key,
      name: mirrorName,
      value
    });
    return;
  }
  const batch = {};
  for(const [key, value] of pending.entries()) {
    batch[key] = value;
  }
  pending.clear();
  messagePort.invokeVoid('mirror', {
    accountNumber,
    name: mirrorName,
    batch: true,
    value: batch
  });
}

function scheduleMirroredQueue(storage, scheduledProp, flushMethodName) {
  if(storage[scheduledProp]) {
    return;
  }
  storage[scheduledProp] = true;
  queueMicrotask(() => storage[flushMethodName]());
}

export const mirroringMethods = {
  flushMirroredDialogs() {
    flushMirroredQueue(this, 'pendingMirroredDialogs', 'pendingMirroredDialogsScheduled', 'dialogs');
  },

  scheduleFlushMirroredDialogs() {
    scheduleMirroredQueue(this, 'pendingMirroredDialogsScheduled', 'flushMirroredDialogs');
  },

  flushMirroredDialogLists() {
    flushMirroredQueue(this, 'pendingMirroredDialogLists', 'pendingMirroredDialogListsScheduled', 'dialogLists');
  },

  scheduleFlushMirroredDialogLists() {
    scheduleMirroredQueue(this, 'pendingMirroredDialogListsScheduled', 'flushMirroredDialogLists');
  },

  mirrorDialog(dialog) {
    if(!isDialog(dialog)) {
      return;
    }
    if(!this.pendingMirroredDialogs) {
      this.pendingMirroredDialogs = new Map();
    }
    this.pendingMirroredDialogs.set('' + dialog.peerId, dialog);
    this.scheduleFlushMirroredDialogs();
  },

  mirrorDialogList(kind, key, value) {
    if(!this.pendingMirroredDialogLists) {
      this.pendingMirroredDialogLists = new Map();
    }
    this.pendingMirroredDialogLists.set(`${kind}:${key}`, value);
    this.scheduleFlushMirroredDialogLists();
  },

  mirrorAllDialogs(port) {
    if(!port) {
      this.pendingMirroredDialogs?.clear();
      this.pendingMirroredDialogLists?.clear();
    }
    const messagePort = MTProtoMessagePort.getInstance();
    if(!messagePort) {
      return;
    }
    messagePort.invokeVoid('mirror', {
      accountNumber: this.getAccountNumber(),
      name: 'dialogs',
      value: this.dialogs
    }, port);
    const topics = {};
    for(const [peerId, cache] of this.forumTopics) {
      for(const [id, topic] of cache.topics) {
        topics[`${peerId}_${id}`] = topic;
      }
    }
    messagePort.invokeVoid('mirror', {
      accountNumber: this.getAccountNumber(),
      name: 'dialogLists',
      value: {saved: this.savedDialogs, topics}
    }, port);
  },

  mirrorDroppedDialog(peerId) {
    if(!this.pendingMirroredDialogs) {
      this.pendingMirroredDialogs = new Map();
    }
    this.pendingMirroredDialogs.set('' + peerId, undefined);
    this.scheduleFlushMirroredDialogs();
  },

  getDialogMessageForState(dialog) {
    const {peerId} = dialog;
    const threadId = isSavedDialog(dialog) ? dialog.savedPeerId : undefined;
    const historyStorage = this.appMessagesManager.getHistoryStorage(peerId, threadId);
    const messagesStorage = this.appMessagesManager.getHistoryMessagesStorage(peerId);
    const history = historyStorage.history.slice;
    let incomingMessage;
    for(let i = 0, length = history.length; i < length; ++i) {
      const mid = history[i];
      const message = this.appMessagesManager.getMessageFromStorage(messagesStorage, mid);
      if(message && !message.pFlags.is_outgoing) {
        incomingMessage = message;
        break;
      }
    }
    return incomingMessage;
  },

  persistDialogToLocalCache(dialog, incomingMessage) {
    if(!isDialog(dialog)) {
      return;
    }
    const accountNumber = getStorageAccountNumber(this);
    if(!accountNumber) {
      return;
    }
    const {peerId} = dialog;
    const peer = typeof this.appPeersManager?.getPeer === 'function' ? this.appPeersManager.getPeer(peerId) : undefined;
    persistDialogSnapshot({
      accountNumber,
      dialogs: [dialog],
      peers: peer ? {[peerId]: peer} : undefined
    });
    if(incomingMessage) {
      persistMessagesSnapshot({
        accountNumber,
        peerId,
        messages: [incomingMessage]
      });
    }
  },

  setDialogToState(dialog) {
    if(!isDialog(dialog)) {
      return;
    }
    const {peerId, pts} = dialog;
    const incomingMessage = this.getDialogMessageForState(dialog);
    if(incomingMessage) {
      const peerIds = getPeerIdsFromMessage(incomingMessage);
      this.peersStorage.requestPeersForKey(peerIds, `topMessage_${peerId}`);
    }
    dialog.topMessage = incomingMessage;
    if(peerId.isAnyChat() && pts) {
      const newPts = this.apiUpdatesManager.getChannelState(peerId.toChatId(), pts).pts;
      dialog.pts = newPts;
    }
    this.storage.set({
      [peerId]: dialog
    });
    this.mirrorDialog(dialog);
    this.persistDialogToLocalCache(dialog, incomingMessage);
    this.peersStorage.requestPeer(peerId, 'dialog');
  },

  clearDialogFromState(dialog, keepLocal) {
    if(!isDialog(dialog)) {
      return;
    }
    const {peerId} = dialog;
    this.peersStorage.requestPeersForKey([], `topMessage_${peerId}`);
    this.peersStorage.releasePeer(peerId, 'dialog');
    this.storage.delete(peerId, keepLocal);
    if(!keepLocal) {
      const accountNumber = getStorageAccountNumber(this);
      if(accountNumber) {
        deleteDialogSnapshot({accountNumber, peerId});
      }
    }
  }
};
