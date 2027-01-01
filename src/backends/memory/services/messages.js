import {BACKEND_EVENTS} from '@backend/contract/events';
import {buildService} from './helpers';
import {MEMORY_ENTITY_TYPES, deepFreeze, makeMemoryMediaEnvelope, makeMemoryMessage, makeMemoryPhoto} from '../entities';

export function createMemoryMessagesService(store, events, context) {
  const getMessageByPeer = (peerId, mid) => store.getMessagesMap(peerId).get(mid);

  const getMessageById = (mid) => {
    for(const map of store.messagesByPeer.values()) {
      if(map.has(mid)) return map.get(mid);
    }
    return undefined;
  };

  return buildService('messages', context, {
    getHistory: ({peerId, offsetId = 0, limit = 50} = {}) => {
      const all = store.getOrderedMessages(peerId);
      const filtered = offsetId ? all.filter((m) => m.id < offsetId) : all;
      const messages = filtered.slice(0, limit);
      return {
        messages,
        count: all.length,
        isEnd: {top: messages.length >= filtered.length, bottom: true}
      };
    },
    getMessageByPeer,
    getMessageById,
    getMessageFromStorage: (storage, mid) => storage?.get?.(mid) ?? getMessageById(mid),
    getDialogOnly: (peerId) => store.dialogs.get(peerId),
    getDialogs: ({folderId = 0, limit = 50} = {}) => {
      const dialogs = [...store.dialogs.values()]
        .filter((d) => d.folderId === folderId)
        .sort((a, b) => b.topMessageId - a.topMessageId)
        .slice(0, limit);
      return {dialogs, isEnd: true, count: dialogs.length};
    },
    generateMessageId: () => store.allocateMessageId(),
    canSend: ({peerId}) => Boolean(store.getPeer(peerId)),
    canEdit: (msg) => Boolean(msg && msg.entityType === MEMORY_ENTITY_TYPES.MESSAGE && msg.flags.outgoing),
    canDeleteMessage: (msg) => Boolean(msg),
    isMessageUnread: (msg) => Boolean(msg?.flags?.unread),
    isDialogUnread: (dialog) => Boolean(dialog && (dialog.unreadCount > 0 || dialog.flags.unreadMark)),
    getInboxReadMaxId: (peerId) => store.dialogs.get(peerId)?.readInboxMaxId ?? 0,
    sendText: ({peerId, text = '', entities = []} = {}) => {
      const id = store.allocateMessageId();
      const msg = makeMemoryMessage({
        id,
        peerId,
        senderId: store.myId,
        body: text,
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
    readHistory: (peerId, maxId) => {
      const map = store.getMessagesMap(peerId);
      const dialog = store.dialogs.get(peerId);
      const targetMaxId = maxId ?? dialog?.topMessageId ?? 0;
      let changed = false;
      for(const [id, msg] of map.entries()) {
        if(id <= targetMaxId && msg.flags.unread) {
          map.set(id, makeMemoryMessage({
            id: msg.id,
            peerId: msg.peerId,
            senderId: msg.senderId,
            sentAt: msg.sentAt,
            editedAt: msg.editedAt,
            body: msg.body,
            formatRuns: msg.formatRuns,
            attachment: msg.attachment,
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
    },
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
    subscribeHistoryStorages: (listener) => {
      store.historySubscribers.add(listener);
      return () => store.historySubscribers.delete(listener);
    },
    getTypings: (peerId) => store.typingsByPeer.get(peerId) ?? []
  }, {
    peek: getMessageByPeer,
    peekMessageById: getMessageById,
    peekMessageFromStorage: (storage, mid) => storage?.get?.(mid) ?? getMessageById(mid),
    peekHistoryMessagesStorageKey: (peerId) => `memory:${peerId}`,
    peekGlobalHistoryMessagesStorageKey: () => 'memory:global',
    peekLogsMessagesStorageKey: () => 'memory:logs',
    peekHistoryStorages: () => store.messagesByPeer,
    peekStorageMessages: (storageKey) => {
      const peerId = Number(String(storageKey || '').replace(/^memory:/, ''));
      return store.getMessagesMap(peerId);
    },
    peekGroupsFirstMessage: (msg) => msg,
    peekMessagesByGroupedId: () => [],
    peekMidsByGroupedId: () => []
  });
}
