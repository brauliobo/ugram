import {BACKEND_EVENTS} from '@backend/contract/events';
import {peerIdFromStorageKey} from '../historySource';
import {readMemoryHistory} from './readHistory';
import {buildService} from './helpers';
import {MEMORY_ENTITY_TYPES, deepFreeze, makeMemoryMediaEnvelope, makeMemoryMessage, makeMemoryPhoto} from '../entities';

export function createMemoryMessagesService(store, events, context) {
  const canEdit = (msg) => msg?.entityType === MEMORY_ENTITY_TYPES.MESSAGE && msg.flags.outgoing;
  const getMessageByPeer = (peerId, mid) => store.messagesByPeer.get(peerId)?.get(mid);

  return buildService('messages', context, {
    getHistory: ({peerId, beforeId, afterId, aroundId, inclusive, oldestFirst, offsetDate, limit = 50}) => {
      const all = store.getOrderedMessages(peerId);
      const anchor = aroundId ?? afterId ?? beforeId;
      let start = 0;
      if(oldestFirst) start = all.length - limit;
      else if(offsetDate !== undefined) {
        start = all.filter((msg) => msg.sentAt >= offsetDate).length - Math.floor(limit / 2);
      } else if(anchor) {
        const position = all.filter((msg) => msg.id > anchor).length;
        const past = position + Number(all[position]?.id === anchor);
        if(aroundId !== undefined) start = past - Math.floor(limit / 2);
        else if(afterId !== undefined) start = (inclusive ? past : position) - limit;
        else start = inclusive ? position : past;
      }
      const messages = all.slice(Math.max(0, start), Math.max(0, start + limit));
      return {
        messages,
        history: messages.map(({id}) => id),
        count: all.length,
        isEnd: {top: start + limit >= all.length, bottom: start <= 0}
      };
    },
    getReplyTarget: ({peerId, replyTo}) => replyTo && getMessageByPeer(replyTo.peerId ?? peerId, replyTo.messageId),
    getReadState: ({peerId}) => {
      const dialog = store.dialogs.get(peerId);
      const maxMessageId = dialog?.readInboxMaxId ?? 0;
      return {maxMessageId, unreadCursor: dialog?.unreadCount ? maxMessageId : 0};
    },
    getFirstMessageToEdit: ({peerId, forReply, mid, up}) => {
      const messages = store.getOrderedMessages(peerId);
      const index = messages.findIndex((message) => message.id === mid);
      if(mid && index === -1) return;
      const candidates = !mid || up ? messages.slice(index + 1) : messages.slice(0, index).reverse();
      return candidates.find((message) => forReply || canEdit(message));
    },
    clearHistory: ({peerId, justClear}) => {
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
    get: ({peerId, messageId, messageIds}) => messageIds ?
      messageIds.map((id) => getMessageByPeer(peerId, id)) :
      getMessageByPeer(peerId, messageId),
    canSend: ({peerId}) => Boolean(store.getPeer(peerId)),
    canEdit,
    cantForwardDeleteMids: (storageKey, mids) => {
      const messages = store.getMessagesMap(peerIdFromStorageKey(storageKey));
      return {cantForward: true, cantDelete: !mids.length || mids.some((mid) => !messages.has(mid))};
    },
    canDeleteMessage: (msg) => Boolean(msg),
    isMessageUnread: (msg) => Boolean(msg?.flags?.unread),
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
    sendMedia: ({peerId, caption = '', files: [photo]}) => {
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
    edit: ({peerId, messageId: mid, text, entities}) => {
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
        formatRuns: entities ?? existing.formatRuns,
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
    markRead: ({peerId, maxMessageId, messageIds}) => readMemoryHistory(store, events, peerId, maxMessageId, messageIds),
    setTyping: ({peerId, action = {entityType: MEMORY_ENTITY_TYPES.TYPING_ACTION, actionKind: 'typing'}}) => {
      const list = deepFreeze([{userId: store.myId, action}]);
      store.typingsByPeer.set(peerId, list);
      events.dispatch(BACKEND_EVENTS.PEER_TYPINGS, {peerId, typings: list});
      return true;
    },
    getTypings: (peerId) => store.typingsByPeer.get(peerId) ?? []
  }, {
    peek: getMessageByPeer,
    peekGroupsFirstMessage: (msg) => msg,
    peekMessagesByGroupedId: () => [],
    peekMidsByGroupedId: () => []
  });
}
