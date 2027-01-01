import {BACKEND_EVENTS} from '@backend/contract/events';
import {peerIdFromStorageKey} from '../historySource';
import {buildService} from './helpers';
import {MEMORY_ENTITY_TYPES, deepFreeze, makeMemoryMediaEnvelope, makeMemoryMessage, makeMemoryPhoto} from '../entities';

export function createMemoryMessagesService(store, events, context) {
  const canEdit = (msg) => msg?.entityType === MEMORY_ENTITY_TYPES.MESSAGE && msg.flags.outgoing;
  const getMessageByPeer = (peerId, mid) => store.messagesByPeer.get(peerId)?.get(mid);

  const getMessageById = (mid) => {
    for(const map of store.messagesByPeer.values()) {
      if(map.has(mid)) return map.get(mid);
    }
    return undefined;
  };

  function readHistory({peerId, maxId}) {
    const map = store.getMessagesMap(peerId);
    const dialog = store.dialogs.get(peerId);
    const targetMaxId = maxId ?? dialog?.topMessageId ?? 0;
    let changed = false;
    for(const [id, msg] of map.entries()) {
      if(id <= targetMaxId && msg.flags.unread) {
        map.set(id, makeMemoryMessage({
          ...msg,
          flags: {...msg.flags, unread: false}
        }));
        changed = true;
      }
    }
    const unreadCount = [...map.values()].filter((m) => !m.flags.outgoing && m.flags.unread).length;
    const updatedDialog = store.ensureDialog(peerId, {
      readInboxMaxId: Math.max(dialog?.readInboxMaxId || 0, targetMaxId),
      unreadCount
    });
    if(changed || dialog?.unreadCount !== unreadCount) {
      events.dispatch(BACKEND_EVENTS.DIALOG_UNREAD, {dialog: updatedDialog});
    }
    return updatedDialog;
  }

  function patchFlags(peerId, patch) {
    const flags = {...store.dialogs.get(peerId).flags, ...patch};
    const dialog = store.ensureDialog(peerId, {flags});
    events.dispatch(BACKEND_EVENTS.DIALOGS_MULTIUPDATE, new Map([[peerId, {dialog}]]));
    return dialog;
  }

  function mutePeer({peerId, muteUntil}) {
    store.mutedUntil.set(peerId, muteUntil);
    const dialog = store.ensureDialog(peerId, {notifyMuted: store.isPeerMuted(peerId)});
    events.dispatch(BACKEND_EVENTS.DIALOG_NOTIFY_SETTINGS, dialog);
  }

  return buildService('messages', context, {
    getHistory: ({peerId, offsetId = 0, includeOffset, limit = 50} = {}) => {
      const all = store.getOrderedMessages(peerId);
      const filtered = offsetId ? all.filter((m) => includeOffset ? m.id <= offsetId : m.id < offsetId) : all;
      const messages = filtered.slice(0, limit);
      return {
        messages,
        count: all.length,
        isEnd: {top: messages.length >= filtered.length, bottom: true}
      };
    },
    getMessageByPeer,
    reloadMessage: getMessageByPeer,
    reloadMessages: (peerId, mids) => mids.map((mid) => getMessageByPeer(peerId, mid)),
    getReplyTarget: ({peerId, replyTo}) => replyTo && getMessageByPeer(replyTo.peerId ?? peerId, replyTo.messageId),
    getReadMaxIdIfUnread: (peerId) => {
      const dialog = store.dialogs.get(peerId);
      return dialog?.unreadCount ? dialog.readInboxMaxId : 0;
    },
    getFirstMessageToEdit: ({peerId, forReply, mid, up}) => {
      const messages = store.getOrderedMessages(peerId);
      const index = messages.findIndex((message) => message.id === mid);
      if(mid && index === -1) return;
      const candidates = !mid || up ? messages.slice(index + 1) : messages.slice(0, index).reverse();
      return candidates.find((message) => forReply || canEdit(message));
    },
    toggleDialogPin: ({peerId}) => patchFlags(peerId, {pinned: !store.dialogs.get(peerId).flags.pinned}),
    markDialogUnread: ({peerId, read}) => {
      if(read) readHistory({peerId});
      const dialog = patchFlags(peerId, {unreadMark: !read && !store.dialogs.get(peerId).flags.unreadMark});
      events.dispatch(BACKEND_EVENTS.DIALOG_UNREAD, {dialog});
    },
    mutePeer,
    togglePeerMute: ({peerId, mute = !store.isPeerMuted(peerId)}) => mutePeer({peerId, muteUntil: mute ? Infinity : 0}),
    flushHistory: ({peerId, justClear}) => {
      const msgs = new Set(store.getMessagesMap(peerId).keys());
      store.messagesByPeer.delete(peerId);
      const dialog = store.ensureDialog(peerId, {topMessageId: 0, unreadCount: 0});
      if(!justClear) {
        store.dialogs.delete(peerId);
        store.dialogSubscribers.forEach((listener) => listener(peerId));
        events.dispatch(BACKEND_EVENTS.DIALOG_DROP, dialog);
      }
      events.dispatch(BACKEND_EVENTS.HISTORY_DELETE, {peerId, msgs});
    },
    saveMessages: (messages, {storage} = {}) => {
      for(const message of messages) {
        if(storage) storage.set(message.id, message);
        else store.putMessage(message);
      }
      return messages;
    },
    getMessageById,
    getMessageFromStorage: (key, mid) => getMessageByPeer(peerIdFromStorageKey(key), mid),
    getDialogOnly: (peerId) => store.dialogs.get(peerId),
    getDialogs: store.getDialogs,
    generateMessageId: () => store.allocateMessageId(),
    canSend: ({peerId}) => Boolean(store.getPeer(peerId)),
    canEdit,
    cantForwardDeleteMids: (storageKey, mids) => {
      const messages = store.getMessagesMap(peerIdFromStorageKey(storageKey));
      return {cantForward: true, cantDelete: !mids.length || mids.some((mid) => !messages.has(mid))};
    },
    canDeleteMessage: (msg) => Boolean(msg),
    isMessageUnread: (msg) => Boolean(msg?.flags?.unread),
    isDialogUnread: (dialog) => Boolean(dialog && (dialog.unreadCount > 0 || dialog.flags.unreadMark)),
    getInboxReadMaxId: (peerId) => store.dialogs.get(peerId)?.readInboxMaxId ?? 0,
    sendText: ({peerId, text = '', entities = [], replyTo} = {}) => {
      const id = store.allocateMessageId();
      const msg = makeMemoryMessage({
        id,
        peerId,
        senderId: store.myId,
        body: text,
        replyTo,
        formatRuns: entities,
        flags: {outgoing: true, unread: false}
      });
      store.putMessage(msg);
      events.dispatch(BACKEND_EVENTS.HISTORY_APPEND, {
        storageKey: `memory:${peerId}`,
        peerId,
        mid: id,
        message: msg
      });
      events.dispatch(BACKEND_EVENTS.MESSAGE_SENT, {
        storageKey: `memory:${peerId}`,
        peerId,
        tempId: id,
        mid: id,
        message: msg
      });
      return msg;
    },
    sendFile: ({peerId, caption = '', photo = {}} = {}) => {
      const id = store.allocateMessageId();
      const asset = photo.entityType === MEMORY_ENTITY_TYPES.PHOTO ?
        photo :
        makeMemoryPhoto({id: photo.id || `photo-${id}`, width: photo.width, height: photo.height, url: photo.url});
      const attachment = makeMemoryMediaEnvelope({
        mediaKind: 'photo',
        asset,
        spoiler: photo.spoiler
      });
      const msg = makeMemoryMessage({
        id,
        peerId,
        senderId: store.myId,
        body: caption,
        attachment,
        flags: {outgoing: true, unread: false}
      });
      store.putMessage(msg);
      events.dispatch(BACKEND_EVENTS.HISTORY_APPEND, {
        storageKey: `memory:${peerId}`,
        peerId,
        mid: id,
        message: msg
      });
      events.dispatch(BACKEND_EVENTS.MESSAGE_SENT, {
        storageKey: `memory:${peerId}`,
        peerId,
        tempId: id,
        mid: id,
        message: msg
      });
      return msg;
    },
    editMessage: (messageOrPeerId, text, options = {}) => {
      const peerId = typeof messageOrPeerId === 'object' ? messageOrPeerId.peerId : messageOrPeerId;
      const mid = typeof messageOrPeerId === 'object' ? messageOrPeerId.id : options.mid;
      const existing = getMessageByPeer(peerId, mid);
      if(!existing) {
        throw new Error(`Memory message ${peerId}:${mid} not found`);
      }
      const updated = makeMemoryMessage({
        id: existing.id,
        peerId: existing.peerId,
        senderId: existing.senderId,
        sentAt: existing.sentAt,
        replyTo: existing.replyTo,
        editedAt: Math.floor(Date.now() / 1000),
        body: text,
        formatRuns: options.entities ?? existing.formatRuns,
        attachment: existing.attachment,
        flags: existing.flags
      });
      store.getMessagesMap(peerId).set(mid, updated);
      events.dispatch(BACKEND_EVENTS.HISTORY_EDIT, {peerId, mid, message: updated});
      events.dispatch(BACKEND_EVENTS.MESSAGE_EDIT, {
        storageKey: `memory:${peerId}`,
        peerId,
        mid,
        message: updated
      });
      return updated;
    },
    delete: ({peerId, messageIds: mids = []}) => {
      const map = store.getMessagesMap(peerId);
      const deleted = new Set();
      for(const mid of mids) {
        if(map.delete(mid)) deleted.add(mid);
      }
      if(deleted.size) {
        const remaining = store.getOrderedMessages(peerId);
        const topMessageId = remaining[0]?.id ?? 0;
        store.ensureDialog(peerId, {topMessageId});
        events.dispatch(BACKEND_EVENTS.HISTORY_DELETE, {peerId, msgs: deleted});
      }
      return [...deleted];
    },
    readHistory,
    readAllHistory: (peerId) => readHistory({peerId}),
    readMessages: (peerId, mids = []) => {
      const maxId = mids.length ? Math.max(...mids) : 0;
      const map = store.getMessagesMap(peerId);
      for(const mid of mids) {
        const msg = map.get(mid);
        if(msg?.flags?.unread) {
          map.set(mid, makeMemoryMessage({
            ...msg,
            flags: {...msg.flags, unread: false}
          }));
        }
      }
      const unreadCount = [...map.values()].filter((m) => !m.flags.outgoing && m.flags.unread).length;
      const dialog = store.dialogs.get(peerId);
      const updatedDialog = store.ensureDialog(peerId, {
        readInboxMaxId: Math.max(dialog?.readInboxMaxId || 0, maxId),
        unreadCount
      });
      events.dispatch(BACKEND_EVENTS.DIALOG_UNREAD, {dialog: updatedDialog});
      return updatedDialog;
    },
    setTyping: ({peerId, action = {entityType: MEMORY_ENTITY_TYPES.TYPING_ACTION, actionKind: 'typing'}}) => {
      const list = deepFreeze([{userId: store.myId, action}]);
      store.typingsByPeer.set(peerId, list);
      events.dispatch(BACKEND_EVENTS.PEER_TYPINGS, {peerId, typings: list});
      return true;
    },
    getTypings: (peerId) => store.typingsByPeer.get(peerId) ?? []
  }, {
    peek: getMessageByPeer,
    peekMessageById: getMessageById,
    peekGroupsFirstMessage: (msg) => msg,
    peekMessagesByGroupedId: () => [],
    peekMidsByGroupedId: () => []
  });
}
