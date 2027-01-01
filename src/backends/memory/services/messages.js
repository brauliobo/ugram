import {BACKEND_EVENTS} from '@backend/contract/events';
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
      return store.appendMessage(msg);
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
      return store.appendMessage(msg);
    },
    edit: ({peerId, messageId, text, entities}) => store.editMessage(peerId, messageId, text, {formatRuns: entities}),
    delete: ({peerId, messageIds}) => [...store.deleteMessages(peerId, messageIds)],
    markRead: ({peerId, maxMessageId, messageIds}) => readMemoryHistory(store, events, peerId, maxMessageId, messageIds),
    setTyping: ({peerId, action = {entityType: MEMORY_ENTITY_TYPES.TYPING_ACTION, actionKind: 'typing'}}) => {
      const list = deepFreeze([{userId: store.myId, action}]);
      store.typingsByPeer.set(peerId, list);
      events.dispatch(BACKEND_EVENTS.PEER_TYPINGS, {peerId, typings: list});
      return true;
    },
    getTypings: (peerId) => store.typingsByPeer.get(peerId) ?? []
  }, {
    peek: getMessageByPeer
  });
}
