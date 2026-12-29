import tsNow from '@helpers/tsNow';
import {randomLong} from '@helpers/random';
import {GENERAL_TOPIC_ID, EPHEMERAL_MESSAGE_ID_OFFSET} from '@appManagers/constants';
import copy from '@helpers/object/copy';
import isEphemeralMessageId from '@appManagers/utils/messageId/isEphemeralMessageId';
import isEphemeralMessage from '@appManagers/utils/messages/isEphemeralMessage';
import resolveEphemeralCommand from '@appManagers/utils/bots/resolveEphemeralCommand';
import ctx from '@environment/ctx';
import noop from '@helpers/noop';
import makeError from '@helpers/makeError';
import getMessageThreadId from '@appManagers/utils/messages/getMessageThreadId';
import {EPHEMERAL_MESSAGE_KEEP_DURATION, __rest, EPHEMERAL_RETRY_KEEP_DURATION, EPHEMERAL_RETRY_MAX_COUNT, EPHEMERAL_REPLY_RESOLVE_DELAY} from '@appManagers/messages/shared';

export class MessagesEphemeralMixin {
  pruneEphemeralMessages() {
      this.pruneEphemeralRetries();
      const minDate = tsNow(true) - EPHEMERAL_MESSAGE_KEEP_DURATION;
      for(const [peerId, midsById] of this.ephemeralMidsByPeerId) {
          const storage = this.getHistoryMessagesStorage(peerId);
          const expiredIds = [];
          for(const [ephemeralId, mid] of midsById) {
              const message = this.getMessageFromStorage(storage, mid);
              if(!message || message.date < minDate) {
                  expiredIds.push(ephemeralId);
              }
          }
          if(expiredIds.length) {
              this.removeEphemeralMessages(peerId, expiredIds);
          }
      }
  }

  onUpdateNewEphemeralMessage(update) {
      const {message} = update;
      if(this.getEphemeralMessage(this.getEphemeralPeerId(message), message.id)) {
          return;
      }
      if(this.hasUnresolvedEphemeralReply(message)) {
          this.queuePendingEphemeralMessage(message);
          return;
      }
      this.insertEphemeralMessage(message);
      this.flushPendingEphemeralMessages();
  }

  onUpdateEditEphemeralMessage(update) {
      const {message} = update;
      const peerId = this.getEphemeralPeerId(message);
      const existing = this.getEphemeralMessage(peerId, message.id);
      if(existing) {
          this.editEphemeralMessage(message, existing);
      }
      else {
          const key = this.getEphemeralPendingKey(peerId, message.id);
          if(this.hasUnresolvedEphemeralReply(message)) {
              this.queuePendingEphemeralMessage(message);
              return;
          }
          this.pendingEphemeralMessages.delete(key);
          this.insertEphemeralMessage(message);
          this.flushPendingEphemeralMessages();
      }
  }

  onUpdateDeleteEphemeralMessages(update) {
      this.removeEphemeralMessages(this.appPeersManager.getPeerId(update.peer), update.ids);
  }

  isEphemeralMessage(message) {
      return isEphemeralMessage(message);
  }

  getEphemeralMessage(peerId, ephemeralId) {
      const mids = this.ephemeralMidsByPeerId.get(peerId);
      const mid = mids === null || mids === void 0 ? void 0 : mids.get(ephemeralId);
      if(mid === undefined) {
          return;
      }
      const message = this.getMessageByPeer(peerId, mid);
      if(this.isEphemeralMessage(message)) {
          return message;
      }
      mids.delete(ephemeralId);
      const order = this.ephemeralOrderByPeerId.get(peerId);
      order === null || order === void 0 ? void 0 : order.delete(ephemeralId);
      if(order && !order.size) {
          this.ephemeralOrderByPeerId.delete(peerId);
      }
      if(!mids.size) {
          this.ephemeralMidsByPeerId.delete(peerId);
      }
  }

  getEphemeralHistory({peerId, threadId, limit}) {
      const midsById = this.ephemeralMidsByPeerId.get(peerId);
      if(!midsById) {
          return [];
      }
      const isForum = this.appPeersManager.isForum(peerId);
      const isBotforum = this.appPeersManager.isBotforum(peerId);
      const mids = [];
      for(const mid of midsById.values()) {
          const message = this.getMessageByPeer(peerId, mid);
          if(!this.isEphemeralMessage(message) ||
              (threadId !== undefined &&
                  getMessageThreadId(message, {isForum, isBotforum}) !== threadId)) {
              continue;
          }
          mids.push(mid);
      }
      const order = this.ephemeralOrderByPeerId.get(peerId);
      mids.sort((a, b) => {
          const aMessage = this.getMessageByPeer(peerId, a);
          const bMessage = this.getMessageByPeer(peerId, b);
          return bMessage.date - aMessage.date ||
              ((order === null || order === void 0 ? void 0 : order.get(bMessage.ephemeral_id)) || 0) - ((order === null || order === void 0 ? void 0 : order.get(aMessage.ephemeral_id)) || 0);
      });
      return limit === undefined ? mids : mids.slice(0, Math.max(0, limit));
  }

  getEphemeralSendReceiverId(message) {
      var _a, _b;
      const receiverId = message.pFlags.out ?
          message.ephemeral_receiver_id :
          ((_a = message.fromId) === null || _a === void 0 ? void 0 : _a.isUser()) ? message.fromId.toUserId() : undefined;
      return receiverId && ((_b = this.appUsersManager.getUser(receiverId)) === null || _b === void 0 ? void 0 : _b._) === 'user' ?
          receiverId :
          undefined;
  }

  resolveEphemeralCommand(peerId, text) {
      if(!this.appPeersManager.isAnyGroup(peerId)) {
          return {state: 'none'};
      }
      const fullChat = this.appProfileManager.getCachedFullChat(peerId.toChatId());
      const candidates = [];
      const addCandidate = (botId, commands) => {
          if(!botId || !(commands === null || commands === void 0 ? void 0 : commands.length)) {
              return;
          }
          const bot = this.appUsersManager.getUser(botId);
          candidates.push({
              botId,
              commands,
              username: (bot === null || bot === void 0 ? void 0 : bot._) === 'user' ?
                  this.appPeersManager.getPeerUsername(botId.toPeerId(false)) :
                  undefined,
              available: (bot === null || bot === void 0 ? void 0 : bot._) === 'user'
          });
      };
      const botInfos = fullChat && 'bot_info' in fullChat ? fullChat.bot_info : undefined;
      for(const botInfo of botInfos || []) {
          addCandidate(+botInfo.user_id, botInfo.commands);
      }
      const commandsByBot = this.appProfileManager.getCachedBotCommands(peerId);
      for(const id in commandsByBot || {}) {
          addCandidate(+id, commandsByBot[id]);
      }
      return resolveEphemeralCommand(text, candidates);
  }

  getEphemeralSendContext(peerId, text, replyToMsgId, replyTo, ephemeral, ephemeralReceiverId) {
      var _a;
      const hasEphemeralReply = (replyTo === null || replyTo === void 0 ? void 0 : replyTo._) === 'inputReplyToEphemeralMessage' ||
          (!!replyToMsgId &&
              (this.isEphemeralMessageId(replyToMsgId) ||
                  this.isEphemeralMessage(this.getMessageByPeer(peerId, replyToMsgId))));
      if(!this.appPeersManager.isAnyGroup(peerId)) {
          return ephemeral || hasEphemeralReply ?
              this.blockEphemeralSend(peerId, 'unavailable') :
              undefined;
      }
      let replyMessage;
      if(replyToMsgId) {
          replyMessage = this.getMessageByPeer(peerId, replyToMsgId);
      }
      else if((replyTo === null || replyTo === void 0 ? void 0 : replyTo._) === 'inputReplyToEphemeralMessage') {
          replyMessage = this.getEphemeralMessage(peerId, replyTo.id);
      }
      if(hasEphemeralReply && !replyMessage) {
          return this.blockEphemeralSend(peerId, 'unavailable');
      }
      if(replyMessage) {
          if(this.isEphemeralMessage(replyMessage)) {
              if(replyMessage.pFlags.out) {
                  return this.blockEphemeralSend(peerId, 'unavailable');
              }
              const receiverId = this.getEphemeralSendReceiverId(replyMessage);
              if(receiverId) {
                  return {
                      drop: false,
                      receiverId,
                      replyTo: {
                          _: 'inputReplyToEphemeralMessage',
                          id: replyMessage.ephemeral_id
                      }
                  };
              }
              return this.blockEphemeralSend(peerId, 'unavailable');
          }
      }
      if(ephemeralReceiverId) {
          return ((_a = this.appUsersManager.getUser(ephemeralReceiverId)) === null || _a === void 0 ? void 0 : _a._) === 'user' ?
              {drop: false, receiverId: ephemeralReceiverId} :
              this.blockEphemeralSend(peerId, 'unavailable');
      }
      const commandResolution = this.resolveEphemeralCommand(peerId, text);
      if(commandResolution.state === 'resolved') {
          return {drop: false, receiverId: commandResolution.receiverId};
      }
      if(commandResolution.state !== 'none') {
          return this.blockEphemeralSend(peerId, commandResolution.state);
      }
      if(ephemeral) {
          return this.blockEphemeralSend(peerId, 'unavailable');
      }
  }

  blockEphemeralSend(peerId, reason) {
      this.rootScope.dispatchEvent('ephemeral_send_blocked', {peerId, reason});
      return {drop: true};
  }

  sendEphemeralMessage(_a) {
      var {peerId, receiverId, randomId = randomLong()} = _a, params = __rest(_a, ['peerId', 'receiverId', 'randomId']);
      return this.invokeEphemeralMessageSend(Object.assign(Object.assign({}, params), {peerId,
          receiverId,
          randomId}));
  }

  invokeEphemeralMessageSend(params, retryId) {
      const {peerId, receiverId, randomId} = params, apiParams = __rest(params, ['peerId', 'receiverId', 'randomId']);
      return this.apiManager.invokeApi('ephemeral.sendMessage', Object.assign(Object.assign({}, apiParams), {peer: this.appPeersManager.getInputPeerById(peerId), receiver_id: this.appUsersManager.getUserInput(receiverId), random_id: randomId})).then((updates) => {
          if(retryId !== undefined) {
              this.pendingEphemeralRetries.delete(retryId);
          }
          this.apiUpdatesManager.processUpdateMessage(updates);
          return updates;
      }).catch((error) => {
          this.registerEphemeralRetry(peerId, {
              type: 'message',
              params
          }, retryId);
          throw error;
      });
  }

  retryEphemeralMessage(retryId) {
      const retry = this.pendingEphemeralRetries.get(retryId);
      if(!retry || retry.expiresAt <= Date.now()) {
          this.pendingEphemeralRetries.delete(retryId);
          return Promise.reject(makeError('MESSAGE_ID_INVALID'));
      }
      const {action} = retry;
      if(action.type === 'message') {
          return this.invokeEphemeralMessageSend(action.params, retryId);
      }
      this.pendingEphemeralRetries.delete(retryId);
      return this.sendFile(action.options).then(noop);
  }

  registerEphemeralRetry(peerId, action, retryId = ++this.ephemeralRetryId) {
      this.pruneEphemeralRetries();
      this.pendingEphemeralRetries.delete(retryId);
      this.pendingEphemeralRetries.set(retryId, {
          expiresAt: Date.now() + EPHEMERAL_RETRY_KEEP_DURATION,
          action
      });
      if(this.pendingEphemeralRetries.size > EPHEMERAL_RETRY_MAX_COUNT) {
          this.pendingEphemeralRetries.delete(this.pendingEphemeralRetries.keys().next().value);
      }
      this.rootScope.dispatchEvent('ephemeral_send_error', {peerId, retryId});
  }

  pruneEphemeralRetries() {
      const now = Date.now();
      for(const [retryId, retry] of this.pendingEphemeralRetries) {
          if(retry.expiresAt <= now) {
              this.pendingEphemeralRetries.delete(retryId);
          }
      }
  }

  deleteEphemeralMessage(peerId, mid) {
      var _a;
      const message = this.getMessageByPeer(peerId, mid);
      if(!this.isEphemeralMessage(message)) {
          return Promise.resolve();
      }
      const receiverId = message.ephemeral_receiver_id;
      const ephemeralId = message.ephemeral_id;
      this.removeEphemeralMessages(peerId, [ephemeralId]);
      if(!receiverId || ((_a = this.appUsersManager.getUser(receiverId)) === null || _a === void 0 ? void 0 : _a._) !== 'user') {
          return Promise.resolve();
      }
      return this.apiManager.invokeApi('ephemeral.deleteMessage', {
          peer: this.appPeersManager.getInputPeerById(peerId),
          receiver_id: this.appUsersManager.getUserInput(receiverId),
          id: ephemeralId
      }).catch(noop).then(noop);
  }

  reportEphemeralMessage(peerId, mid, option, message = '') {
      const ephemeralMessage = this.getMessageByPeer(peerId, mid);
      if(!this.isEphemeralMessage(ephemeralMessage) || ephemeralMessage.pFlags.out) {
          return Promise.reject({type: 'MESSAGE_ID_INVALID'});
      }
      return this.apiManager.invokeApi('ephemeral.reportMessage', {
          peer: this.appPeersManager.getInputPeerById(peerId),
          id: ephemeralMessage.ephemeral_id,
          option,
          message
      });
  }

  getEphemeralCallbackAnswer(peerId, mid, data) {
      var _a;
      const message = this.getMessageByPeer(peerId, mid);
      if(!this.isEphemeralMessage(message)) {
          const answer = {
              _: 'messages.botCallbackAnswer',
              pFlags: {},
              cache_time: 0
          };
          return Promise.resolve(answer);
      }
      const receiverId = this.getEphemeralSendReceiverId(message);
      const isForum = this.appPeersManager.isForum(peerId);
      const isBotforum = this.appPeersManager.isBotforum(peerId);
      const threadId = (isForum || isBotforum) ?
          getMessageThreadId(message, {isForum, isBotforum}) :
          undefined;
      if(receiverId && threadId && (!isForum || threadId !== GENERAL_TOPIC_ID)) {
          const hints = (_a = this.ephemeralCallbackTopicHints.get(peerId)) !== null && _a !== void 0 ? _a : new Map();
          hints.set(receiverId, threadId);
          this.ephemeralCallbackTopicHints.set(peerId, hints);
      }
      return this.apiManager.invokeApi('ephemeral.getCallbackAnswer', {
          peer: this.appPeersManager.getInputPeerById(peerId),
          id: message.ephemeral_id,
          data
      }, {stopTime: -1, noErrorBox: true});
  }

  getEphemeralPendingKey(peerId, ephemeralId) {
      return `${peerId}_${ephemeralId}`;
  }

  getEphemeralPeerId(message) {
      return this.appPeersManager.getPeerId(message.peer_id);
  }

  hasUnresolvedEphemeralReply(message) {
      const replyTo = message.reply_to;
      if((replyTo === null || replyTo === void 0 ? void 0 : replyTo._) !== 'messageReplyHeader' ||
          !replyTo.pFlags.reply_to_ephemeral ||
          replyTo.reply_to_msg_id === undefined) {
          return false;
      }
      return !this.getEphemeralMessage(this.getEphemeralPeerId(message), replyTo.reply_to_msg_id);
  }

  queuePendingEphemeralMessage(message) {
      var _a;
      const peerId = this.getEphemeralPeerId(message);
      const key = this.getEphemeralPendingKey(peerId, message.id);
      const existing = this.pendingEphemeralMessages.get(key);
      this.pendingEphemeralMessages.set(key, {
          message,
          deadline: (_a = existing === null || existing === void 0 ? void 0 : existing.deadline) !== null && _a !== void 0 ? _a : Date.now() + EPHEMERAL_REPLY_RESOLVE_DELAY
      });
      this.schedulePendingEphemeralMessagesTimeout();
  }

  schedulePendingEphemeralMessagesTimeout() {
      if(this.pendingEphemeralMessagesTimeout) {
          ctx.clearTimeout(this.pendingEphemeralMessagesTimeout);
          this.pendingEphemeralMessagesTimeout = undefined;
      }
      if(!this.pendingEphemeralMessages.size) {
          return;
      }
      let nearestDeadline = Infinity;
      for(const {deadline} of this.pendingEphemeralMessages.values()) {
          nearestDeadline = Math.min(nearestDeadline, deadline);
      }
      this.pendingEphemeralMessagesTimeout = ctx.setTimeout(() => {
          this.pendingEphemeralMessagesTimeout = undefined;
          this.flushPendingEphemeralMessages(true);
      }, Math.max(0, nearestDeadline - Date.now()));
  }

  flushPendingEphemeralMessages(flushExpired = false) {
      let inserted;
      do {
          inserted = false;
          const now = Date.now();
          for(const [key, pending] of this.pendingEphemeralMessages) {
              const unresolved = this.hasUnresolvedEphemeralReply(pending.message);
              const forceMissingReply = unresolved && flushExpired && pending.deadline <= now;
              if(unresolved && !forceMissingReply) {
                  continue;
              }
              this.pendingEphemeralMessages.delete(key);
              this.insertEphemeralMessage(pending.message, forceMissingReply);
              inserted = true;
          }
      } while(inserted);
      this.schedulePendingEphemeralMessagesTimeout();
  }

  getEphemeralBotId(message) {
      if(message.pFlags.out) {
          return +message.receiver_id;
      }
      const fromId = this.appPeersManager.getPeerId(message.from_id);
      return fromId.isUser() ? fromId.toUserId() : undefined;
  }

  takeEphemeralCallbackTopicHint(message) {
      if(message.pFlags.out) {
          return;
      }
      const peerId = this.getEphemeralPeerId(message);
      const botId = this.getEphemeralBotId(message);
      const hints = this.ephemeralCallbackTopicHints.get(peerId);
      const threadId = hints === null || hints === void 0 ? void 0 : hints.get(botId);
      if(threadId !== undefined) {
          hints.delete(botId);
          if(!hints.size) {
              this.ephemeralCallbackTopicHints.delete(peerId);
          }
      }
      return threadId;
  }

  isEphemeralMessageId(mid) {
      return isEphemeralMessageId(mid);
  }

  generateEphemeralMessageId(peerId, ephemeralId) {
      const storage = this.getHistoryMessagesStorage(peerId);
      let rawId = ephemeralId >>> 0;
      let mid = EPHEMERAL_MESSAGE_ID_OFFSET + rawId;
      do {
          if(!storage.has(mid)) {
              return mid;
          }
          rawId = (rawId + 1) >>> 0;
          mid = EPHEMERAL_MESSAGE_ID_OFFSET + rawId;
      } while(rawId !== (ephemeralId >>> 0));
      throw makeError('UNKNOWN');
  }

  makeEphemeralMessage(message, localMid, forceMissingReply) {
      const peerId = this.getEphemeralPeerId(message);
      let ephemeralReplyTarget;
      let replyTo = message.reply_to && copy(message.reply_to);
      if((replyTo === null || replyTo === void 0 ? void 0 : replyTo._) === 'messageReplyHeader') {
          replyTo.pFlags = Object.assign({}, replyTo.pFlags);
          if(replyTo.pFlags.reply_to_ephemeral && replyTo.reply_to_msg_id !== undefined) {
              const originalMessage = this.getEphemeralMessage(peerId, replyTo.reply_to_msg_id);
              if(originalMessage) {
                  ephemeralReplyTarget = originalMessage;
                  replyTo.reply_to_msg_id = originalMessage.mid;
              }
              else if(forceMissingReply) {
                  delete replyTo.pFlags.reply_to_ephemeral;
                  delete replyTo.reply_to_msg_id;
              }
          }
      }
      let topMsgId = message.top_msg_id;
      if(topMsgId === undefined && ephemeralReplyTarget) {
          const isForum = this.appPeersManager.isForum(peerId);
          const isBotforum = this.appPeersManager.isBotforum(peerId);
          const targetThreadId = (isForum || isBotforum) ?
              getMessageThreadId(ephemeralReplyTarget, {isForum, isBotforum}) :
              undefined;
          if(targetThreadId && (!isForum || targetThreadId !== GENERAL_TOPIC_ID)) {
              topMsgId = targetThreadId;
          }
      }
      if(topMsgId === undefined &&
          (replyTo === null || replyTo === void 0 ? void 0 : replyTo._) !== 'messageReplyStoryHeader' &&
          !(replyTo === null || replyTo === void 0 ? void 0 : replyTo.reply_to_top_id) &&
          !(replyTo === null || replyTo === void 0 ? void 0 : replyTo.reply_to_msg_id)) {
          topMsgId = this.takeEphemeralCallbackTopicHint(message);
      }
      if(topMsgId !== undefined) {
          if((replyTo === null || replyTo === void 0 ? void 0 : replyTo._) !== 'messageReplyHeader') {
              replyTo = {
                  _: 'messageReplyHeader',
                  pFlags: {}
              };
          }
          replyTo.pFlags.forum_topic = true;
          replyTo.reply_to_top_id = topMsgId;
      }
      if((replyTo === null || replyTo === void 0 ? void 0 : replyTo._) === 'messageReplyHeader' &&
          !Object.values(replyTo.pFlags).some(Boolean) &&
          replyTo.reply_to_msg_id === undefined &&
          replyTo.reply_to_peer_id === undefined &&
          replyTo.reply_from === undefined &&
          replyTo.reply_media === undefined &&
          replyTo.reply_to_top_id === undefined &&
          replyTo.quote_text === undefined &&
          replyTo.quote_entities === undefined &&
          replyTo.quote_offset === undefined &&
          replyTo.todo_item_id === undefined &&
          replyTo.poll_option === undefined &&
          replyTo.reply_to_msg_deleted === undefined) {
          replyTo = undefined;
      }
      const localMessage = {
          _: 'message',
          pFlags: Object.assign(Object.assign({}, (message.pFlags.out ? {out: true} : {})), {ephemeral: true}),
          id: localMid,
          from_id: message.from_id,
          peer_id: message.peer_id,
          date: message.date,
          message: message.message,
          entities: message.entities,
          media: message.media,
          reply_markup: message.reply_markup,
          reply_to: replyTo,
          ephemeral_id: message.id,
          ephemeral_receiver_id: +message.receiver_id
      };
      return localMessage;
  }

  insertEphemeralMessage(message, forceMissingReply = false) {
      const peerId = this.getEphemeralPeerId(message);
      if(message.date < tsNow(true) + this.timeManager.getServerTimeOffset() - EPHEMERAL_MESSAGE_KEEP_DURATION) {
          return;
      }
      const existing = this.getEphemeralMessage(peerId, message.id);
      if(existing) {
          return existing;
      }
      const storage = this.getHistoryMessagesStorage(peerId);
      const localMessage = this.makeEphemeralMessage(message, this.generateEphemeralMessageId(peerId, message.id), forceMissingReply);
      const storedMessage = this.saveMessage(localMessage, {storage});
      delete storedMessage.pFlags.unread;
      storedMessage.storageKey = storage.key;
      this.setMessageToStorage(storage, storedMessage);
      let mids = this.ephemeralMidsByPeerId.get(peerId);
      if(!mids) {
          this.ephemeralMidsByPeerId.set(peerId, mids = new Map());
      }
      mids.set(message.id, storedMessage.mid);
      let order = this.ephemeralOrderByPeerId.get(peerId);
      if(!order) {
          this.ephemeralOrderByPeerId.set(peerId, order = new Map());
      }
      const ephemeralOrder = ++this.ephemeralOrder;
      order.set(message.id, ephemeralOrder);
      storedMessage.ephemeral_order = ephemeralOrder;
      this.rootScope.dispatchEvent('ephemeral_history_append', {
          storageKey: storage.key,
          message: storedMessage
      });
      return storedMessage;
  }

  editEphemeralMessageOnServer(message, text, options = {}) {
      if(!message || !this.isEphemeralMessage(message)) {
          return Promise.reject({type: 'MESSAGE_EDIT_FORBIDDEN'});
      }
      const peerId = message.peerId;
      const receiverId = message.ephemeral_receiver_id || message.receiver_id;
      const id = message.ephemeral_id || message.id;
      const entities = options.entities ? this.getInputEntities(options.entities) : undefined;
      // Welcome-template edits use inputUserEmpty and newer welcome flags; callers can pass the raw receiver while layer 228 omits those flags.
      return this.apiManager.invokeApi('ephemeral.editMessage', {
          peer: this.appPeersManager.getInputPeerById(peerId),
          receiver_id: options.receiver || this.appUsersManager.getUserInput(receiverId),
          id,
          message: text,
          media: options.newMedia,
          entities,
          reply_markup: options.replyMarkup
      }).then((updates) => {
          this.apiUpdatesManager.processUpdateMessage(updates);
          return updates;
      });
  }

  editEphemeralMessage(message, oldMessage) {
      const storage = this.getHistoryMessagesStorage(oldMessage.peerId);
      const newMessage = Object.assign(Object.assign({}, oldMessage), {pFlags: Object.assign({}, oldMessage.pFlags), message: message.message, entities: message.entities, media: message.media, reply_markup: message.reply_markup});
      delete newMessage.totalEntities;
      this.saveMessage(newMessage, {storage});
      delete newMessage.pFlags.unread;
      this.setMessageToStorage(storage, newMessage);
      this.handleEditedMessage(oldMessage, newMessage, storage);
      this.dispatchMessageEditEvent(newMessage, storage.key);
  }

  removeEphemeralMessages(peerId, ephemeralIds) {
      const midsById = this.ephemeralMidsByPeerId.get(peerId);
      const storage = this.getHistoryMessagesStorage(peerId);
      const deletedMids = new Set();
      for(const ephemeralId of ephemeralIds) {
          this.pendingEphemeralMessages.delete(this.getEphemeralPendingKey(peerId, ephemeralId));
          const mid = midsById === null || midsById === void 0 ? void 0 : midsById.get(ephemeralId);
          midsById === null || midsById === void 0 ? void 0 : midsById.delete(ephemeralId);
          const order = this.ephemeralOrderByPeerId.get(peerId);
          order === null || order === void 0 ? void 0 : order.delete(ephemeralId);
          if(order && !order.size) {
              this.ephemeralOrderByPeerId.delete(peerId);
          }
          if(mid === undefined) {
              continue;
          }
          const message = this.getMessageFromStorage(storage, mid);
          if(this.isEphemeralMessage(message) && message.ephemeral_id === ephemeralId) {
              this.handleReleasingMessage(message, storage);
              this.deleteMessageFromStorage(storage, mid);
              deletedMids.add(mid);
          }
      }
      if(midsById && !midsById.size) {
          this.ephemeralMidsByPeerId.delete(peerId);
      }
      this.schedulePendingEphemeralMessagesTimeout();
      if(!deletedMids.size) {
          return;
      }
      this.rootScope.dispatchEvent('ephemeral_history_delete', {peerId, msgs: deletedMids});
  }

  stripEphemeralReply(options) {
      var _a;
      const isEphemeralReply = ((_a = options.replyTo) === null || _a === void 0 ? void 0 : _a._) === 'inputReplyToEphemeralMessage' ||
          (!!options.replyToMsgId &&
              (this.isEphemeralMessageId(options.replyToMsgId) ||
                  this.isEphemeralMessage(this.getMessageByPeer(options.peerId, options.replyToMsgId))));
      if(!isEphemeralReply) {
          return false;
      }
      options.replyToMsgId = undefined;
      options.replyTo = undefined;
      options.replyToQuote = undefined;
      options.replyToPollOption = undefined;
      options.replyToPeerId = undefined;
      return true;
  }

  stripStaleEphemeralReply(options) {
      const replyTo = options.replyTo;
      const message = options.replyToMsgId ?
          this.getMessageByPeer(options.peerId, options.replyToMsgId) :
          (replyTo === null || replyTo === void 0 ? void 0 : replyTo._) === 'inputReplyToEphemeralMessage' ?
              this.getEphemeralMessage(options.peerId, replyTo.id) :
              undefined;
      if((this.isEphemeralMessageId(options.replyToMsgId) ||
          (replyTo === null || replyTo === void 0 ? void 0 : replyTo._) === 'inputReplyToEphemeralMessage') &&
          !this.isEphemeralMessage(message)) {
          return this.stripEphemeralReply(options);
      }
      return false;
  }
}
