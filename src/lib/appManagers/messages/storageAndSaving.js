import {SliceEnd} from '@helpers/slicedArray';
import {NULL_PEER_ID, HIDDEN_PEER_ID} from '@appManagers/constants';
import getObjectKeysAndSort from '@helpers/object/getObjectKeysAndSort';
import MTProtoMessagePort from '@lib/mainWorker/mainMessagePort';
import getGroupedText from '@appManagers/utils/messages/getGroupedText';
import getMessageThreadId from '@appManagers/utils/messages/getMessageThreadId';
import wrapMessageEntities from '@lib/richTextProcessor/wrapMessageEntities';
import isLegacyMessageId from '@appManagers/utils/messageId/isLegacyMessageId';
import {joinDeepPath} from '@helpers/object/setDeepProperty';
import isMessageOutAlwaysRead from '@appManagers/utils/messages/isMessageOutAlwaysRead';
import {isSavedDialog} from '@appManagers/utils/dialogs/isDialog';
import getFwdFromName from '@appManagers/utils/messages/getFwdFromName';
import filterUnique from '@helpers/array/filterUnique';
import {GLOBAL_HISTORY_PEER_ID} from '@appManagers/messages/shared';
import {getLocalCacheDb} from '@/ugram/storage/localCacheDb';
import {isProtectedHistoryPeer, persistMessagesSnapshot} from '@/ugram/storage/localCacheHydrator';
import {telegramRecordCodec} from '@/backends/telegram/storage/recordCodec';

export class MessagesStorageAndSavingMixin {
  persistMessagesToLocalCache(messages, fallbackPeerId) {
      const accountNumber = typeof this.getAccountNumber === 'function' ? this.getAccountNumber() : undefined;
      if(!accountNumber || !Array.isArray(messages) || !messages.length) {
          return;
      }
      const byPeer = new Map();
      for(let i = 0; i < messages.length; ++i) {
          const message = messages[i];
          if(!message || message._ === 'messageEmpty' || this.isEphemeralMessage?.(message)) {
              continue;
          }
          if(message.pFlags?.is_scheduled || message.pFlags?.is_outgoing) {
              continue;
          }
          const peerId = message.peerId ?? fallbackPeerId;
          const mid = message.mid ?? message.id;
          if(peerId === undefined || peerId === null || mid === undefined || mid === null || peerId === GLOBAL_HISTORY_PEER_ID) {
              continue;
          }
          let list = byPeer.get(peerId);
          if(!list) {
              list = [];
              byPeer.set(peerId, list);
          }
          list.push(message);
      }
      getLocalCacheDb(accountNumber, {codec: telegramRecordCodec});
      for(const [peerId, list] of byPeer.entries()) {
          const snapshotOptions = {
              accountNumber,
              peerId,
              messages: list
          };
          if(isProtectedHistoryPeer(peerId, accountNumber)) {
              snapshotOptions.maxMessagesPerChat = Infinity;
          }
          persistMessagesSnapshot(snapshotOptions);
      }
  }

  onMessageModification(message, storage) {
      const targetStorage = storage !== null && storage !== void 0 ? storage : this.getHistoryMessagesStorage(message.peerId);
      this.setMessageToStorage(targetStorage, message);
      if(!targetStorage || targetStorage.type === 'history') {
          this.persistMessagesToLocalCache([message], message.peerId);
      }
  }

  updateMessageContextForDeletion(message, deletion, newMid) {
      const context = this.getReferenceContextByMessage(message, true);
      if(!context) {
          return;
      }
      let deleted = false;
      const {searchStorages} = context;
      searchStorages === null || searchStorages === void 0 ? void 0 : searchStorages.forEach((searchStorage) => {
          if(!deletion && searchStorage.filterMessage(message)) {
              return;
          }
          deleted = true;
          searchStorage.history.delete(message.mid);
          if(searchStorage.count) {
              searchStorage.count = Math.max(0, searchStorage.count - 1);
          }
          searchStorages.delete(searchStorage);
          if(this.historyMaxIdSubscribed.has(searchStorage.key) && !newMid) {
              this.rootScope.dispatchEvent('history_delete_key', {historyKey: searchStorage.key, mid: message.mid});
          }
      });
      if(!deleted) {
          return;
      }
      if(searchStorages && !searchStorages.size) {
          delete context.searchStorages;
      }
      if(!Object.keys(context).length) {
          delete this.references[message.peerId + '_' + message.mid];
      }
  }

  updateMessageContextForInserting(message) {
      const threadId = getMessageThreadId(message);
      const searchStorages = this.searchesStorage[message.peerId];
      if(!searchStorages) {
          return;
      }
      const context = this.getReferenceContextByMessage(message, true);
      const contextSearchStorages = context === null || context === void 0 ? void 0 : context.searchStorages;
      const searchStorages2 = filterUnique([searchStorages[undefined], searchStorages[threadId]].filter(Boolean));
      searchStorages2.forEach((searchStorages) => {
          for(const key in searchStorages) {
              const searchStorage = searchStorages[key];
              if(contextSearchStorages === null || contextSearchStorages === void 0 ? void 0 : contextSearchStorages.has(searchStorage)) {
                  continue;
              }
              if(!searchStorage.filterMessage(message)) {
                  continue;
              }
              const {first, last} = searchStorage.history;
              const {mid} = message;
              let inserted = true;
              if(first.isEnd(SliceEnd.Both) && first[0] === undefined) {
                  searchStorage.history.unshift(mid);
              }
              else if(first.isEnd(SliceEnd.Bottom) && first[0] < mid) {
                  searchStorage.history.unshift(mid);
              }
              else if(last.isEnd(SliceEnd.Top) && last[last.length - 1] > mid) {
                  searchStorage.history.push(mid);
              }
              else {
                  const found = searchStorage.history.findSliceOffset(mid);
                  const slice = (found === null || found === void 0 ? void 0 : found.slice) || [];
                  const lowerIndex = slice.findIndex((_mid) => mid > _mid);
                  const lowerValue = slice[lowerIndex];
                  const higherValue = slice[lowerIndex - 1];
                  if(lowerValue && higherValue) {
                      slice.splice(lowerIndex, 0, mid);
                  }
                  else {
                      inserted = false;
                      this.log.error('cannot insert message for search filter', message, found, searchStorage);
                  }
              }
              if(inserted) {
                  searchStorage.onMidInsertion(mid);
                  ++searchStorage.count;
              }
              this.log('inserting message for search filter', message.mid, key);
          }
      });
  }

  updateMessageContext(message) {
      this.updateMessageContextForDeletion(message);
      this.updateMessageContextForInserting(message);
  }

  modifyMessage(message, callback, storage, local) {
      message = callback(message) || message;
      if(storage !== false)
          this.onMessageModification(message, storage);
      if(!local)
          this.setDialogToStateIfMessageIsTop(message);
      this.updateMessageContext(message);
      return message;
  }

  iterateHistoryStorages(storages, callback) {
      if(!storages) {
          return;
      }
      if('key' in storages) {
          callback(storages);
          return;
      }
      for(const key in storages) {
          const storage = storages[key];
          this.iterateHistoryStorages(storage, callback);
      }
  }

  mirrorAllMessages(port) {
      if(!port) {
          this.pendingMirroredMessages?.clear();
      }
      const mirror = {};
      [
          this.messagesStorageByPeerId,
          this.scheduledMessagesStorage
      ].forEach((storages) => {
          for(const key in storages) {
              const storage = storages[key];
              mirror[storage.key] = Object.fromEntries(storage.entries());
          }
      });
      MTProtoMessagePort.getInstance().invokeVoid('mirror', {
          name: 'messages',
          value: mirror,
          accountNumber: this.getAccountNumber()
      }, port);
      const historyMirror = {};
      [
          this.historiesStorage,
          this.searchesStorage,
          this.threadsStorage
      ].forEach((storages) => {
          this.iterateHistoryStorages(storages, (historyStorage) => {
              historyMirror[historyStorage.key] = this.historyStorageAsTransferable(historyStorage);
          });
      });
      MTProtoMessagePort.getInstance().invokeVoid('mirror', {
          name: 'historyStorage',
          value: historyMirror,
          accountNumber: this.getAccountNumber()
      }, port);
  }

  getMessagesStorageByKey(key) {
      const s = key.split('_');
      const peerId = +s[0];
      const type = s[1];
      return type === 'scheduled' ? this.getScheduledMessagesStorage(peerId) : this.getHistoryMessagesStorage(peerId);
  }

  getMessageFromStorage(storage, mid) {
      storage = this.getMessagesStorage(storage);
      const localMessage = storage === null || storage === void 0 ? void 0 : storage.get(mid);
      if(this.isEphemeralMessage(localMessage)) {
          return localMessage;
      }
      // * use global storage instead
      if((storage === null || storage === void 0 ? void 0 : storage.type) === 'history' && isLegacyMessageId(mid)) {
          storage = this.getGlobalHistoryMessagesStorage();
      }
      return storage === null || storage === void 0 ? void 0 : storage.get(mid) /*  || this.generateEmptyMessage(mid) */;
  }

  flushMirroredMessages() {
      this.pendingMirroredMessagesScheduled = false;
      const pending = this.pendingMirroredMessages;
      if(!pending || !pending.size) {
          return;
      }
      const messagePort = MTProtoMessagePort.getInstance();
      if(!messagePort) {
          pending.clear();
          return;
      }
      const accountNumber = this.getAccountNumber();
      if(pending.size === 1) {
          const [[key, value]] = pending.entries();
          pending.clear();
          messagePort.invokeVoid('mirror', {
              name: 'messages',
              key,
              value,
              accountNumber
          });
          return;
      }
      const batch = {};
      for(const [key, value] of pending.entries()) {
          batch[key] = value;
      }
      pending.clear();
      messagePort.invokeVoid('mirror', {
          name: 'messages',
          batch: true,
          value: batch,
          accountNumber
      });
  }

  scheduleFlushMirroredMessages() {
      if(this.pendingMirroredMessagesScheduled) {
          return;
      }
      this.pendingMirroredMessagesScheduled = true;
      queueMicrotask(() => this.flushMirroredMessages());
  }

  queueMirroredMessage(storageKey, mid, value) {
      if(!this.pendingMirroredMessages) {
          this.pendingMirroredMessages = new Map();
      }
      this.pendingMirroredMessages.set(joinDeepPath(storageKey, mid), value);
      this.scheduleFlushMirroredMessages();
  }

  setMessageToStorage(storage, message) {
      storage = this.getMessagesStorage(storage);
      if(!storage) {
          return;
      }
      const {mid} = message;
      // * global storage mirror (worker-side; main thread populates 0_history from legacy history mirror)
      if(storage.type === 'history' &&
          isLegacyMessageId(mid) &&
          storage.peerId !== GLOBAL_HISTORY_PEER_ID &&
          !this.isEphemeralMessage(message)) {
          const globalStorage = this.getGlobalHistoryMessagesStorage();
          globalStorage?.set(mid, message);
      }
      if(storage.type !== 'grouped' && storage.type !== 'temp') {
          this.queueMirroredMessage(storage.key, mid, message);
      }
      return storage.set(mid, message);
  }

  deleteMessageFromStorage(storage, mid) {
      if(!storage) {
          return;
      }
      const message = storage.get(mid);
      if(storage.type === 'history' &&
          isLegacyMessageId(mid) &&
          storage.peerId !== GLOBAL_HISTORY_PEER_ID &&
          !this.isEphemeralMessage(message)) {
          const globalStorage = this.getGlobalHistoryMessagesStorage();
          globalStorage?.delete(mid);
      }
      if(storage.type !== 'grouped' && storage.type !== 'temp') {
          this.queueMirroredMessage(storage.key, mid, undefined);
      }
      return storage.delete(mid);
  }

  deleteMessageFromHistoryStorage(peerId, mid) {
      const storage = this.getHistoryMessagesStorage(peerId);
      return this.deleteMessageFromStorage(storage, mid);
  }

  createMessageStorage(peerId, type) {
      const storage = new Map();
      storage.peerId = peerId;
      storage.type = type;
      storage.key = `${peerId}_${type}`;
      /* let num = 0;
      Object.defineProperty(storage, 'num', {
        get: () => ++num,
        set: (_num: number) => num = _num,
        enumerable: false
      });

      Object.defineProperty(storage, 'generateIndex', {
        value: (message: any) => {
          if(message.index === undefined) {
            message.index = (message.date * 0x10000) + (storage.num & 0xFFFF);
          }
        },
        enumerable: false
      }); */
      return storage;
  }

  getHistoryMessagesStorage(peerId) {
      var _a;
      var _b;
      return (_a = (_b = this.messagesStorageByPeerId)[peerId]) !== null && _a !== void 0 ? _a : (_b[peerId] = this.createMessageStorage(peerId, 'history'));
  }

  getLogsMessagesStorage(peerId) {
      var _a;
      var _b;
      return (_a = (_b = this.logsMessagesStorage)[peerId]) !== null && _a !== void 0 ? _a : (_b[peerId] = this.createMessageStorage(peerId, 'logs'));
  }

  getGlobalHistoryMessagesStorage() {
      return this.getHistoryMessagesStorage(GLOBAL_HISTORY_PEER_ID);
  }

  getMessagesStorage(key) {
      if(typeof (key) === 'object') {
          return key;
      }
      else {
          return this.getMessagesStorageByKey(key);
      }
  }

  getMessageById(messageId) {
      if(isLegacyMessageId(messageId)) {
          return this.getMessageFromStorage(this.getGlobalHistoryMessagesStorage(), messageId);
      }
      return this.generateEmptyMessage(messageId);
      // for(const peerId in this.messagesStorageByPeerId) {
      //   if(this.appPeersManager.isChannel(peerId.toPeerId())) {
      //     continue;
      //   }
      //   const message = this.messagesStorageByPeerId[peerId].get(messageId);
      //   if(message) {
      //     return message;
      //   }
      // }
      // return this.getMessageFromStorage(null, messageId);
  }

  getMessageByPeer(peerId, messageId) {
      if(!peerId) {
          return this.getMessageById(messageId);
      }
      return this.getMessageFromStorage(this.getHistoryMessagesStorage(peerId), messageId);
  }

  getMessagesByPeer(peerId, messageIds) {
      return messageIds.map((id) => this.getMessageByPeer(peerId, id));
  }

  getMessageByPeerOrFromLogs(peerId, messageId) {
      if(!peerId) {
          return this.getMessageById(messageId);
      }
      return this.getMessageFromStorage(this.getHistoryMessagesStorage(peerId), messageId) || this.getMessageFromStorage(this.getLogsMessagesStorage(peerId), messageId);
  }

  getMessagePeer(message) {
      const toId = (message === null || message === void 0 ? void 0 : message.peer_id) && this.appPeersManager.getPeerId(message.peer_id) || NULL_PEER_ID;
      return toId;
  }

  getGroupedText(grouped_id) {
      const group = this.groupedMessagesStorage[grouped_id];
      return getGroupedText(Array.from(group.values()));
  }

  getGroupsFirstMessage(message) {
      if(!(message === null || message === void 0 ? void 0 : message.grouped_id))
          return message;
      const storage = this.groupedMessagesStorage[message.grouped_id];
      let minMid = Number.MAX_SAFE_INTEGER;
      for(const [mid, message] of storage) {
          if(message.mid < minMid) {
              minMid = message.mid;
          }
      }
      return this.getMessageFromStorage(storage, minMid);
  }

  getMidsByGroupedId(groupedId, sort = 'asc') {
      return getObjectKeysAndSort(this.groupedMessagesStorage[groupedId], sort);
  }

  getMessagesByGroupedId(groupedId) {
      const mids = this.getMidsByGroupedId(groupedId, 'asc');
      const storage = this.groupedMessagesStorage[groupedId];
      return mids.map((mid) => this.getMessageFromStorage(storage, mid));
  }

  getMidsByMessage(message) {
      if(!message)
          return [];
      else if(message.grouped_id)
          return this.getMidsByGroupedId(message.grouped_id);
      else
          return [message.mid];
  }

  filterMessages(message, verify) {
      const out = [];
      if(message.grouped_id) {
          const storage = this.groupedMessagesStorage[message.grouped_id];
          for(const [mid, message] of storage) {
              if(verify(message)) {
                  out.push(message);
              }
          }
      }
      else {
          if(verify(message)) {
              out.push(message);
          }
      }
      return out;
  }

  setMessageUnreadByDialog(message, dialog = this.getDialogOnly(message.peerId)) {
      if(isSavedDialog(dialog)) {
          return false;
      }
      if(message?.pFlags?.out) {
          const peer = this.appPeersManager?.getPeer?.(message.peerId);
          if(isMessageOutAlwaysRead(peer, message, this.rootScope?.myId)) {
              if(message.pFlags.unread) {
                  delete message.pFlags.unread;
                  return true;
              }
              return false;
          }
      }
      if(dialog && message.mid) {
          if(message.mid > dialog[message.pFlags.out ?
              'read_outbox_max_id' :
              'read_inbox_max_id']) {
              if(!message.pFlags.unread) {
                  message.pFlags.unread = true;
                  return true;
              }
          }
      }
      return false;
  }

  saveMessage(message, options = {}) {
      var _a, _b, _c, _d;
      var _e, _f;
      if(!message || message._ === 'messageEmpty') {
          return;
      }
      (_a = message.pFlags) !== null && _a !== void 0 ? _a : (message.pFlags = {});
      // * exclude from state
      // defineNotNumerableProperties(message, ['rReply', 'mid', 'savedFrom', 'fwdFromId', 'fromId', 'peerId', 'reply_to_mid', 'viaBotId']);
      const overwriting = !!message.peerId;
      const peerId = this.getMessagePeer(message);
      const storage = options.storage || this.getHistoryMessagesStorage(peerId);
      const isChannel = message.peer_id._ === 'peerChannel';
      const isBroadcast = isChannel && this.appChatsManager.isBroadcast(peerId.toChatId());
      const isMessage = message._ === 'message';
      const channelId = isChannel ? peerId.toChatId() : undefined;
      if(options.isOutgoing) {
          message.pFlags.is_outgoing = true;
      }
      const mid = this.appMessagesIdsManager.generateMessageId(message.id, channelId);
      message.mid = mid;
      if(isMessage) {
          if(options.isScheduled) {
              message.pFlags.is_scheduled = true;
          }
          if(message.grouped_id) {
              const storage = (_b = (_e = this.groupedMessagesStorage)[_f = message.grouped_id]) !== null && _b !== void 0 ? _b : (_e[_f] = this.createMessageStorage(peerId, 'grouped'));
              this.setMessageToStorage(storage, message);
          }
          if(message.via_bot_id) {
              // ! WARNING
              message.viaBotId = message.via_bot_id;
          }
      }
      const mediaContext = options.isOutgoing ? undefined : {
          type: 'message',
          peerId,
          messageId: mid
      };
      // this.log(dT(), 'msg unread', mid, apiMessage.pFlags.out, dialog && dialog[apiMessage.pFlags.out ? 'read_outbox_max_id' : 'read_inbox_max_id'])
      const replyTo = message.reply_to;
      if(replyTo) {
          if(replyTo._ === 'messageReplyHeader') {
              const replyToChannelId = ((_c = replyTo.reply_to_peer_id) === null || _c === void 0 ? void 0 : _c.channel_id) || channelId;
              if(replyTo.reply_to_msg_id) {
                  replyTo.reply_to_msg_id = message.reply_to_mid = this.appMessagesIdsManager.generateMessageId(replyTo.reply_to_msg_id, replyToChannelId);
                  if(this.deletedMessages.has(`${peerId}_${replyTo.reply_to_msg_id}`)) {
                      replyTo.reply_to_msg_deleted = true;
                  }
              }
              if(replyTo.reply_to_top_id) {
                  replyTo.reply_to_top_id = this.appMessagesIdsManager.generateMessageId(replyTo.reply_to_top_id, replyToChannelId);
              }
              this.saveMessageMedia(replyTo, 'reply_media', mediaContext, options.isScheduled);
          }
      }
      const replies = isMessage && message.replies;
      if(replies) {
          if(replies.max_id)
              replies.max_id = this.appMessagesIdsManager.generateMessageId(replies.max_id, replies.channel_id);
          if(replies.read_max_id)
              replies.read_max_id = this.appMessagesIdsManager.generateMessageId(replies.read_max_id, replies.channel_id);
      }
      if(!overwriting) {
          message.date -= this.timeManager.getServerTimeOffset();
      }
      // storage.generateIndex(message);
      const myId = this.appPeersManager.peerId;
      const fwdHeader = isMessage && message.fwd_from;
      message.peerId = peerId;
      if(peerId === myId /*  && !message.from_id && !message.fwd_from */) {
          if(isMessage && !message.saved_peer_id) {
              let peerId;
              if(!fwdHeader) {
                  peerId = myId;
              }
              else if(fwdHeader.saved_from_peer) {
                  message.saved_peer_id = fwdHeader.saved_from_peer;
              }
              else if(fwdHeader.from_id) {
                  peerId = myId;
              }
              else if(fwdHeader.from_name) {
                  peerId = HIDDEN_PEER_ID;
              }
              else {
                  peerId = myId;
              }
              message.saved_peer_id || (message.saved_peer_id = this.appPeersManager.getOutputPeer(peerId));
          }
          const fromId = (fwdHeader === null || fwdHeader === void 0 ? void 0 : fwdHeader.saved_from_id /*  && (this.appPeersManager.getPeerId(fwdHeader.saved_from_id) !== myId && fwdHeader.saved_from_id) */) || (fwdHeader === null || fwdHeader === void 0 ? void 0 : fwdHeader.from_id);
          message.fromId = fwdHeader ? (fromId && !getFwdFromName(fwdHeader) ? this.appPeersManager.getPeerId(fromId) : NULL_PEER_ID) : myId;
      }
      else if(message.from_id) {
          message.fromId = this.appPeersManager.getPeerId(message.from_id);
      }
      else {
          message.fromId = peerId;
      }
      this.setMessageUnreadByDialog(message);
      if(fwdHeader) {
          // if(peerId === myID) {
          if(fwdHeader.saved_from_msg_id)
              fwdHeader.saved_from_msg_id = this.appMessagesIdsManager.generateMessageId(fwdHeader.saved_from_msg_id, fwdHeader.saved_from_peer.channel_id);
          if(fwdHeader.channel_post)
              fwdHeader.channel_post = this.appMessagesIdsManager.generateMessageId(fwdHeader.channel_post, fwdHeader.from_id.channel_id);
          const peer = fwdHeader.saved_from_peer || fwdHeader.from_id;
          const msgId = fwdHeader.saved_from_msg_id || fwdHeader.channel_post;
          if(peer && msgId) {
              const savedFromPeerId = this.appPeersManager.getPeerId(peer);
              const savedFromMid = this.appMessagesIdsManager.generateMessageId(msgId, peer.channel_id);
              message.savedFrom = savedFromPeerId + '_' + savedFromMid;
          }
          /* if(peerId.isAnyChat() || peerId === myID) {
              message.fromId = appPeersManager.getPeerID(!message.from_id || deepEqual(message.from_id, fwdHeader.from_id) ? fwdHeader.from_id : message.from_id);
            } */
          /* } else {
            apiMessage.fwdPostID = fwdHeader.channel_post;
          } */
          message.fwdFromId = this.appPeersManager.getPeerId(fwdHeader.from_id);
          if(!overwriting) {
              fwdHeader.date -= this.timeManager.getServerTimeOffset();
          }
      }
      /* if(isMessage) {
        const entities = message.entities;
        if(entities && entities.find((entity) => entity._ === 'messageEntitySpoiler')) {
          message.media = {_: 'messageMediaUnsupported'};
        }
      } */
      const unsupported = this.saveMessageMedia(message, 'media', mediaContext, options.isScheduled);
      // if(isMessage && !unsupported && message.entities) {
      //   unsupported = message.entities.some((entity) => entity._ === 'messageEntityCustomEmoji');
      // }
      if(isMessage && unsupported) {
          message.media = {_: 'messageMediaUnsupported'};
          message.message = '';
          delete message.entities;
          delete message.totalEntities;
      }
      if(!isMessage && message.action) {
          const action = message.action;
          const suffix = message.fromId === this.appUsersManager.getSelf().id ? 'You' : '';
          let migrateFrom, migrateTo;
          if(action.photo) {
              action.photo =
                  this.appPhotosManager.savePhoto(action.photo, mediaContext);
          }
          if('document' in action) {
              action.document = this.appDocsManager.saveDoc(action.document, mediaContext);
          }
          switch(action._) {
              case 'messageActionStarGift':
              case 'messageActionStarGiftUnique':
              case 'messageActionStarGiftPurchaseOffer':
                  this.appGiftsManager.saveGiftDocuments(action.gift, mediaContext);
                  break;
              // case 'messageActionChannelEditPhoto':
              case 'messageActionChatEditPhoto':
                  // action.photo = appPhotosManager.savePhoto(action.photo, mediaContext);
                  if((_d = action.photo) === null || _d === void 0 ? void 0 : _d.video_sizes) {
                      // @ts-ignore
                      action._ = isBroadcast ? 'messageActionChannelEditVideo' : 'messageActionChatEditVideo';
                  }
                  else {
                      if(isBroadcast) { // ! messageActionChannelEditPhoto не существует в принципе, это используется для перевода.
                          // @ts-ignore
                          action._ = 'messageActionChannelEditPhoto';
                      }
                  }
                  break;
              case 'messageActionGroupCall': {
                  // assumeType<MessageAction.messageActionGroupCall>(action);
                  this.appGroupCallsManager.saveGroupCall(action.call);
                  let type;
                  if(action.duration === undefined) {
                      type = 'started';
                  }
                  else {
                      type = 'ended';
                  }
                  if(!isBroadcast) {
                      type += '_by' + suffix;
                  }
                  // @ts-ignore
                  action.type = type;
                  break;
              }
              case 'messageActionChatEditTitle':
                  /* if(options.isNew) {
                    const chat = appChatsManager.getChat(peerId.toChatId());
                    chat.title = action.title;
                    appChatsManager.saveApiChat(chat, true);
                  } */
                  if(isBroadcast) {
                      // @ts-ignore
                      action._ = 'messageActionChannelEditTitle';
                  }
                  break;
              case 'messageActionChatDeletePhoto':
                  if(isBroadcast) {
                      // @ts-ignore
                      action._ = 'messageActionChannelDeletePhoto';
                  }
                  break;
              case 'messageActionChatAddUser':
                  if(action.users.length === 1) {
                      // @ts-ignore
                      action.user_id = action.users[0];
                      // @ts-ignore
                      if(message.fromId === action.user_id) {
                          if(isChannel) {
                              // @ts-ignore
                              action._ = 'messageActionChatJoined' + suffix;
                          }
                          else {
                              // @ts-ignore
                              action._ = 'messageActionChatReturn' + suffix;
                          }
                      }
                  }
                  else if(action.users.length > 1) {
                      // @ts-ignore
                      action._ = 'messageActionChatAddUsers';
                  }
                  break;
              case 'messageActionChatDeleteUser':
                  if(message.fromId === action.user_id) {
                      // @ts-ignore
                      action._ = 'messageActionChatLeave' + suffix;
                  }
                  break;
              case 'messageActionChannelMigrateFrom':
                  migrateFrom = action.chat_id.toPeerId(true);
                  migrateTo = peerId;
                  break;
              case 'messageActionChatMigrateTo':
                  migrateFrom = peerId;
                  migrateTo = action.channel_id.toPeerId(true);
                  break;
              case 'messageActionHistoryClear':
                  // apiMessage.deleted = true;
                  message.clear_history = true;
                  delete message.pFlags.out;
                  delete message.pFlags.unread;
                  break;
              case 'messageActionPhoneCall':
                  // @ts-ignore
                  action.type =
                      (action.pFlags.video ? 'video_' : '') +
                          (action.duration !== undefined ? (message.pFlags.out ? 'out_' : 'in_') : '') +
                          (action.duration !== undefined ? 'ok' : (action.reason._ === 'phoneCallDiscardReasonMissed' ?
                              'missed' :
                              'cancelled'));
                  break;
              case 'messageActionPrizeStars':
                  action.giveaway_msg_id = this.appMessagesIdsManager.generateMessageId(action.giveaway_msg_id, this.appPeersManager.getPeerId(action.boost_peer).toChatId());
                  break;
          }
          if(migrateFrom &&
              migrateTo &&
              !this.getMigration(migrateFrom)) {
              this.migrateChecks(migrateFrom, migrateTo);
          }
      }
      if(isMessage && message.message.length && !message.totalEntities) {
          this.wrapMessageEntities(message);
      }
      this.setMessageToStorage(storage, message);
      return message;
  }

  saveMessages(messages, options = {}) {
      if(!messages || messages.saved)
          return messages;
      messages.saved = true;
      messages.forEach((message, idx, arr) => {
          arr[idx] = this.saveMessage(message, options);
      });
      return messages;
  }

  saveMessageMedia(message, key, mediaContext, isScheduled) {
      const media = message[key];
      if(!media) {
          return;
      }
      let unsupported = false;
      switch(media._) {
          case 'messageMediaEmpty': {
              delete message[key];
              break;
          }
          case 'messageMediaPhoto': {
              media.photo = this.appPhotosManager.savePhoto(media.photo, mediaContext);
              break;
          }
          case 'messageMediaPoll': {
              const result = this.appPollsManager.savePoll(media.poll, media.results, message.peerId && message);
              media.poll = result.poll;
              media.results = result.results;
              if(media.attached_media) {
                  const attachedMedia = media.attached_media;
                  if(attachedMedia._ !== 'messageMediaWebPage' || attachedMedia.webpage._ !== 'webPageEmpty') {
                      this.saveMessageMedia(media, 'attached_media', mediaContext);
                  }
              }
              break;
          }
          case 'messageMediaDocument': {
              const originalDoc = media.document;
              media.document = this.appDocsManager.saveDoc(originalDoc, mediaContext, media.alt_documents);
              break;
          }
          case 'messageMediaWebPage': {
              const messageKey = message.peerId ? this.appWebPagesManager.getMessageKeyForPendingWebPage(message.peerId, message.mid, isScheduled) : undefined;
              media.webpage = this.appWebPagesManager.saveWebPage(media.webpage, messageKey, mediaContext);
              if(!media.webpage) {
                  delete message[key];
              }
              break;
          }
          case 'messageMediaGame': {
              media.game = this.appGamesManager.saveGame(media.game, mediaContext);
              break;
          }
          case 'messageMediaInvoice': {
              media.photo = this.appWebDocsManager.saveWebDocument(media.photo);
              const extendedMedia = media.extended_media;
              if((extendedMedia === null || extendedMedia === void 0 ? void 0 : extendedMedia._) === 'messageExtendedMedia') {
                  const extendedMediaMedia = extendedMedia.media;
                  extendedMediaMedia.photo = this.appPhotosManager.savePhoto(extendedMediaMedia.photo, mediaContext);
                  extendedMediaMedia.document = this.appDocsManager.saveDoc(extendedMediaMedia.document, mediaContext);
              }
              break;
          }
          case 'messageMediaStory': {
              const cache = this.appStoriesManager.getPeerStoriesCache(this.appPeersManager.getPeerId(media.peer));
              media.story = this.appStoriesManager.saveStoryItems([media.story], cache)[0];
              break;
          }
          case 'messageMediaGiveawayResults': {
              media.launch_msg_id = this.appMessagesIdsManager.generateMessageId(media.launch_msg_id, media.channel_id);
              break;
          }
          case 'messageMediaPaidMedia': {
              media.extended_media.forEach((extendedMedia) => {
                  if(extendedMedia._ === 'messageExtendedMedia') {
                      this.saveMessageMedia(extendedMedia, 'media', mediaContext, isScheduled);
                  }
              });
              break;
          }
          case 'messageMediaUnsupported': {
              unsupported = true;
              break;
          }
      }
      return unsupported;
  }

  saveApiResult(result) {
      this.appPeersManager.saveApiPeers(result);
      this.saveMessages(result.messages);
  }

  wrapMessageEntities(_message) {
      if('message' in _message) {
          const {message, totalEntities} = wrapMessageEntities(_message.message, _message.entities);
          _message.message = message;
          _message.totalEntities = totalEntities;
      }
      else {
          const {message, totalEntities} = wrapMessageEntities(_message.text, _message.entities);
          _message.text = message;
          _message.entities = totalEntities;
      }
  }

  getReferenceContext(peerId, mid, onlyCached) {
      const key = peerId + '_' + mid;
      let context = this.references[key];
      if(!context && !onlyCached) {
          context = this.references[key] = {};
      }
      return context;
  }

  getReferenceContextByMessage(message, onlyCached) {
      return this.getReferenceContext(message.peerId, message.mid, onlyCached);
  }

  updateMessage(peerId, mid, broadcastEventName) {
      const promise = Promise.resolve(this.reloadMessage(peerId, mid, true)).then(() => {
          const message = this.getMessageByPeer(peerId, mid);
          if(!message) {
              return;
          }
          if(broadcastEventName) {
              this.rootScope.dispatchEvent(broadcastEventName, message);
          }
          return message;
      });
      return promise;
  }

  findPeerIdByMids(mids) {
      for(let length = mids.length, i = length - 1; i >= 0; --i) {
          const mid = mids[i];
          const message = this.getMessageById(mid);
          if(message) {
              return message.peerId;
          }
      }
  }

  getMessagesFromMap(map) {
      const newMap = new Map();
      for(const [key, value] of map) {
          const [peerIdStr, mid] = key.split('_');
          const message = this.getMessageByPeer(peerIdStr.toPeerId(), +mid);
          if(!message) {
              continue;
          }
          newMap.set(message, value);
      }
      return newMap;
  }

  saveLogsMessage(peerId, message) {
      this.saveMessages([message], {storage: this.getLogsMessagesStorage(peerId)});
      return message;
  }
}
