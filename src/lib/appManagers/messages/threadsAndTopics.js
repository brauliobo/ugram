import tsNow from '@helpers/tsNow';
import {randomLong} from '@helpers/random';
import {SliceEnd} from '@helpers/slicedArray';
import {NULL_PEER_ID, REPLIES_PEER_ID, REPLIES_HIDDEN_CHANNEL_ID} from '@appManagers/constants';
import assumeType from '@helpers/assumeType';
import getServerMessageId from '@appManagers/utils/messageId/getServerMessageId';
import ctx from '@environment/ctx';
import getMessageThreadId from '@appManagers/utils/messages/getMessageThreadId';
import getMainGroupedMessage from '@appManagers/utils/messages/getMainGroupedMessage';

export class MessagesThreadsAndTopicsMixin {
  getReplyKeyboard(peerId) {
      return this.getHistoryStorage(peerId).replyMarkup;
  }

  mergeReplyKeyboard(historyStorage, message) {
      var _a, _b;
      // this.log('merge', message.mid, message.reply_markup, historyStorage.reply_markup)
      if(!message) {
          return false;
      }
      const messageReplyMarkup = message.reply_markup;
      if(!messageReplyMarkup &&
          !((_a = message.pFlags) === null || _a === void 0 ? void 0 : _a.out) &&
          !message.action) {
          return false;
      }
      if((messageReplyMarkup === null || messageReplyMarkup === void 0 ? void 0 : messageReplyMarkup._) === 'replyInlineMarkup') {
          return false;
      }
      const lastReplyMarkup = historyStorage.replyMarkup;
      if(messageReplyMarkup) {
          if(lastReplyMarkup && lastReplyMarkup.mid >= message.mid) {
              return false;
          }
          if(messageReplyMarkup.pFlags.selective) {
              return false;
          }
          if(historyStorage.maxOutId &&
              message.mid < historyStorage.maxOutId &&
              messageReplyMarkup.pFlags.single_use) {
              messageReplyMarkup.pFlags.hidden = true;
          }
          messageReplyMarkup.mid = message.mid;
          /* messageReplyMarkup = Object.assign({
            mid: message.mid
          }, messageReplyMarkup); */
          if(messageReplyMarkup._ !== 'replyKeyboardHide') {
              messageReplyMarkup.fromId = this.appPeersManager.getPeerId(message.from_id || message.peer_id);
          }
          historyStorage.replyMarkup = messageReplyMarkup;
          // this.log('set', historyStorage.reply_markup)
          return true;
      }
      if(message.pFlags.out) {
          if(lastReplyMarkup) {
              assumeType(lastReplyMarkup);
              if(lastReplyMarkup.pFlags.single_use &&
                  !lastReplyMarkup.pFlags.hidden &&
                  (message.mid > lastReplyMarkup.mid || message.pFlags.is_outgoing) &&
                  message.message) {
                  lastReplyMarkup.pFlags.hidden = true;
                  // this.log('set', historyStorage.reply_markup)
                  return true;
              }
          }
          else if(!historyStorage.maxOutId ||
              message.mid > historyStorage.maxOutId) {
              historyStorage.maxOutId = message.mid;
          }
      }
      assumeType(message);
      if(((_b = message.action) === null || _b === void 0 ? void 0 : _b._) === 'messageActionChatDeleteUser' &&
          (lastReplyMarkup ?
              message.action.user_id === lastReplyMarkup.fromId :
              this.appUsersManager.isBot(message.action.user_id))) {
          historyStorage.replyMarkup = {
              _: 'replyKeyboardHide',
              mid: message.mid,
              pFlags: {}
          };
          // this.log('set', historyStorage.reply_markup)
          return true;
      }
      return false;
  }

  async subscribeRepliesThread(peerId, mid) {
      const repliesKey = peerId + '_' + mid;
      const subscribed = Object.values(this.threadsToReplies).includes(repliesKey);
      await Promise.all([
          !subscribed && this.getDiscussionMessage(peerId, mid),
          this.updateMessage(peerId, mid, 'replies_updated')
      ]);
  }

  generateThreadServiceStartMessage(message) {
      const {peerId, mid} = message;
      const threadKey = peerId + '_' + mid;
      const serviceStartMid = this.threadsServiceMessagesIdsStorage[threadKey];
      if(serviceStartMid)
          return serviceStartMid;
      const maxMid = Math.max(...this.getMidsByMessage(message));
      const serviceStartMessage = {
          _: 'messageService',
          pFlags: {
              is_single: true
          },
          id: this.generateTempMessageId(peerId, maxMid, true),
          date: message.date,
          from_id: {_: 'peerUser', user_id: NULL_PEER_ID} /* message.from_id */,
          peer_id: message.peer_id,
          action: {
              _: 'messageActionDiscussionStarted'
          },
          reply_to: this.generateReplyHeader(peerId, this.getInputReplyTo({replyToMsgId: mid, threadId: mid}))
      };
      this.saveMessages([serviceStartMessage], {isOutgoing: true});
      return this.threadsServiceMessagesIdsStorage[threadKey] = serviceStartMessage.mid;
  }

  getThreadServiceMessageId(peerId, threadId) {
      return this.threadsServiceMessagesIdsStorage[peerId + '_' + threadId];
  }

  getDiscussionMessage(peerId, mid) {
      return this.apiManager.invokeApiSingle('messages.getDiscussionMessage', {
          peer: this.appPeersManager.getInputPeerById(peerId),
          msg_id: getServerMessageId(mid)
      }).then((result) => {
          var _a;
          this.saveApiResult(result);
          const message = this.getMessageWithReplies(result.messages[0]);
          const threadKey = message.peerId + '_' + message.mid;
          const channelId = message.peerId.toChatId();
          // this.generateThreadServiceStartMessage(message);
          this.log('got discussion message', peerId, mid, result, message.peerId, message.mid);
          const historyStorage = this.getHistoryStorage(message.peerId, message.mid);
          const newMaxId = result.max_id = this.appMessagesIdsManager.generateMessageId(result.max_id, channelId) || 0;
          result.read_inbox_max_id = historyStorage.readMaxId = this.appMessagesIdsManager.generateMessageId((_a = result.read_inbox_max_id) !== null && _a !== void 0 ? _a : message.mid, channelId);
          result.read_outbox_max_id = historyStorage.readOutboxMaxId = this.appMessagesIdsManager.generateMessageId(result.read_outbox_max_id, channelId) || 0;
          const first = historyStorage.history.first;
          if(historyStorage.maxId && historyStorage.maxId < newMaxId && first.isEnd(SliceEnd.Bottom)) {
              first.unsetEnd(SliceEnd.Bottom);
          }
          historyStorage._maxId = newMaxId;
          this.threadsToReplies[threadKey] = peerId + '_' + mid;
          return message;
      });
  }

  editForumTopic(options) {
      const {peerId, topicId, title, iconEmojiId, closed, hidden} = options;
      return this.apiManager.invokeApi('messages.editForumTopic', {
          peer: this.appPeersManager.getInputPeerById(peerId),
          topic_id: getServerMessageId(topicId),
          title,
          icon_emoji_id: iconEmojiId,
          closed,
          hidden
      }).then((updates) => {
          this.apiUpdatesManager.processUpdateMessage(updates);
      });
  }

  async createForumTopic(options) {
      const {peerId, title, iconColor, iconEmojiId} = options;
      const channelId = peerId.isUser() ? undefined : peerId.toChatId();
      const channelFull = channelId ? await this.appProfileManager.getChannelFull(channelId) : undefined;
      const sendAsInputPeer = (channelFull === null || channelFull === void 0 ? void 0 : channelFull.default_send_as) && this.appPeersManager.getInputPeerById(this.appPeersManager.getPeerId(channelFull.default_send_as));
      return this.apiManager.invokeApi('messages.createForumTopic', {
          peer: this.appPeersManager.getInputPeerById(peerId),
          title,
          icon_color: iconColor,
          icon_emoji_id: iconEmojiId,
          random_id: randomLong(),
          send_as: sendAsInputPeer
      }).then((updates) => {
          this.apiUpdatesManager.processUpdateMessage(updates);
          const update = updates.updates.find((update) => update._ === 'updateNewChannelMessage');
          return this.appMessagesIdsManager.generateMessageId(update.message.id, channelId);
      });
  }

  getPendingOrCreateBotforumTopic({peerId, title}) {
      if(this.pendingNewBotforumTopics[peerId]) {
          return this.pendingNewBotforumTopics[peerId];
      }
      const topicCreatedMessage = this.generateTopicCreatedServiceMessage({peerId, title: title || 'New Chat'});
      const temporaryThreadId = topicCreatedMessage.id;
      const storages = [
          this.getHistoryStorage(peerId),
          this.getHistoryStorage(peerId, temporaryThreadId)
      ].filter(Boolean);
      for(const storage of storages) {
          storage.history.unshift(temporaryThreadId);
      }
      const [message] = this.saveMessages([topicCreatedMessage]);
      const storage = this.getHistoryMessagesStorage(peerId);
      this.rootScope.dispatchEvent('history_append', {storageKey: storage.key, message});
      this.createPendingBotforumTopic({
          peerId,
          tempId: topicCreatedMessage.id,
          randomId: topicCreatedMessage.random_id,
          title: title || 'New Chat',
          message: topicCreatedMessage,
          iconColor: topicCreatedMessage.action.icon_color
      });
      return this.pendingNewBotforumTopics[peerId];
  }

  async createPendingBotforumTopic({peerId, title, tempId, randomId, message, iconColor}) {
      const beforeMessageSendCallbacks = [];
      const messageSendCallbacks = [];
      this.pendingNewBotforumTopics[peerId] = {
          tempId,
          beforeMessageSendCallbacks,
          messageSendCallbacks
      };
      const temporaryTopic = this.generateTemporaryTopic(message);
      const dumpTemporaryTopic = this.dialogsStorage.setTemporaryForumTopic(temporaryTopic);
      this.rootScope.dispatchEvent('botforum_pending_topic_created', {peerId, tempId});
      const pendingTopic = this.pendingNewBotforumTopics[peerId];
      this.pendingByRandomId[randomId] = {
          tempId: pendingTopic.tempId,
          threadId: pendingTopic.tempId,
          peerId,
          storage: this.getHistoryMessagesStorage(peerId)
      };
      const updates = await this.apiManager.invokeApi('messages.createForumTopic', {
          peer: this.appPeersManager.getInputPeerById(peerId),
          title,
          icon_color: iconColor,
          random_id: randomId,
          title_missing: true
      });
      if(updates._ === 'updates') {
          const messageIdUpdate = updates.updates.find((update) => update._ === 'updateMessageID');
          if(messageIdUpdate) {
              pendingTopic.newId = this.appMessagesIdsManager.generateMessageId(messageIdUpdate.id);
          }
      }
      this.apiUpdatesManager.processUpdateMessage(updates);
      await this.dialogsStorage.getForumTopicById(peerId, pendingTopic.newId);
      this.rootScope.dispatchEvent('botforum_pending_topic_created', {peerId, tempId, newId: pendingTopic.newId});
      dumpTemporaryTopic();
      delete this.pendingNewBotforumTopics[peerId];
      beforeMessageSendCallbacks.forEach((callback) => callback());
      messageSendCallbacks.forEach((callback) => callback());
  }

  generateTemporaryTopic(message) {
      return {
          _: 'forumTopic',
          id: message.id,
          peerId: message.peerId,
          date: message.date,
          from_id: message.from_id,
          title: message.action.title,
          icon_color: message.action.icon_color,
          top_message: message.id,
          read_inbox_max_id: 0,
          read_outbox_max_id: 0,
          unread_count: 0,
          unread_mentions_count: 0,
          unread_reactions_count: 0,
          unread_poll_votes_count: 0,
          notify_settings: {_: 'peerNotifySettings'},
          pFlags: {
              title_missing: true
          }
      };
  }

  updatePinnedForumTopic(peerId, topicId, pinned) {
      return this.apiManager.invokeApi('messages.updatePinnedForumTopic', {
          peer: this.appPeersManager.getInputPeerById(peerId),
          topic_id: getServerMessageId(topicId),
          pinned
      }).then((updates) => {
          this.apiUpdatesManager.processUpdateMessage(updates);
      });
  }

  reorderPinnedForumTopics(peerId, topicIds, force = false) {
      return this.apiManager.invokeApi('messages.reorderPinnedForumTopics', {
          flags: force ? 1 : 0,
          force: force || undefined,
          peer: this.appPeersManager.getInputPeerById(peerId),
          order: topicIds.map((topicId) => getServerMessageId(topicId))
      }).then((updates) => {
          this.apiUpdatesManager.processUpdateMessage(updates);
          return updates;
      });
  }

  getMessageAuthor(channelId, mid) {
      if(channelId && channelId.isAnyChat()) {
          channelId = channelId.toChatId();
      }
      const serverMessageId = getServerMessageId(mid);
      const cacheKey = channelId + ':' + serverMessageId;
      const cached = this.messageAuthors.get(cacheKey);
      if(cached) {
          return cached;
      }
      const promise = this.apiManager.invokeApiSingleProcess({
          method: 'channels.getMessageAuthor',
          params: {
              channel: this.appChatsManager.getChannelInput(channelId),
              id: serverMessageId
          },
          processResult: (user) => {
              this.appUsersManager.saveApiUsers([user]);
              return user;
          }
      }).catch((error) => {
          if(this.messageAuthors.get(cacheKey) === promise) {
              this.messageAuthors.delete(cacheKey);
          }
          throw error;
      });
      this.messageAuthors.set(cacheKey, promise);
      return promise;
  }

  updateMessageRepliesIfNeeded(threadMessage, add) {
      try { // * на всякий случай, скорее всего это не понадобится
          const threadKey = this.getThreadKey(threadMessage);
          if(threadKey) {
              const repliesKey = this.threadsToReplies[threadKey];
              if(repliesKey) {
                  const [peerId, mid] = repliesKey.split('_');
                  this.updateMessage(peerId.toPeerId(), +mid, 'replies_updated');
              }
              else if(threadMessage.reply_to) { // * regular group replies
                  const threadId = +threadKey.split('_').pop();
                  const originalMessage = this.getMessageByPeer(threadMessage.peerId, threadId);
                  const replies = originalMessage === null || originalMessage === void 0 ? void 0 : originalMessage.replies;
                  if(replies) {
                      this.modifyMessage(originalMessage, (message) => {
                          const replies = message.replies;
                          replies.replies = Math.max(0, replies.replies + (add ? 1 : -1));
                          this.rootScope.dispatchEvent('replies_short_update', message);
                      });
                  }
              }
          }
      }
      catch(err) {
          this.log.error('incrementMessageReplies err', err, threadMessage);
      }
  }

  getThreadKey(threadMessage) {
      let threadKey = '';
      const peerId = threadMessage === null || threadMessage === void 0 ? void 0 : threadMessage.peerId;
      if(!peerId) {
          return threadKey;
      }
      if(peerId.isAnyChat() || this.appPeersManager.isBotforum(peerId) || threadMessage.saved_peer_id) {
          const threadId = getMessageThreadId(threadMessage, {
              isForum: this.appChatsManager.isForum(peerId.toChatId()),
              isBotforum: this.appPeersManager.isBotforum(peerId)
          });
          if(threadId) {
              threadKey = peerId + '_' + threadId;
          }
      }
      return threadKey;
  }

  getBotforumTypingMessage(message) {
      if(message._ !== 'message' || message.pFlags.out)
          return;
      const randomIds = this.typingBotforumMessages.get(message.peerId);
      if(!randomIds)
          return;
      return randomIds.values().next().value; // first value
  }

  guessBotforumTypingMessage(message) {
      var _a, _b;
      if(message._ !== 'message' || message.pFlags.out)
          return;
      const randomIds = this.typingBotforumMessages.get(message.peerId);
      if(!randomIds)
          return;
      let result, resultLength = 0;
      for(const randomId of randomIds) {
          const pendingData = this.pendingByRandomId[randomId];
          const existingMessage = this.getMessageByPeer(pendingData.peerId, pendingData.tempId);
          if((existingMessage === null || existingMessage === void 0 ? void 0 : existingMessage._) !== 'message')
              continue;
          if(((_a = message.message) === null || _a === void 0 ? void 0 : _a.startsWith(existingMessage.message || '')) && ((_b = existingMessage.message) === null || _b === void 0 ? void 0 : _b.length) > resultLength) {
              result = existingMessage;
              resultLength = message.message.length || 0;
          }
      }
      return result === null || result === void 0 ? void 0 : result.random_id;
  }

  deleteBotforumTypingMessageByRandomId(peerId, randomId) {
      const randomIds = this.typingBotforumMessages.get(peerId);
      if(!randomIds)
          return;
      randomIds.delete(randomId);
      if(randomIds.size === 0) {
          this.typingBotforumMessages.delete(peerId);
      }
      const pendingMessage = this.pendingByRandomId[randomId];
      if(pendingMessage) {
          const storages = [this.getHistoryStorage(peerId), this.getHistoryStorage(peerId, pendingMessage.threadId)]
              .filter(Boolean);
          storages.forEach(storage => { var _a; return (_a = storage.history) === null || _a === void 0 ? void 0 : _a.delete(pendingMessage.tempId); });
      }
  }

  getMessageWithReplies(message) {
      return getMainGroupedMessage(this.filterMessages(message, (message) => !!message.replies));
  }

  getMessageWithCommentReplies(message) {
      if(message.peerId !== REPLIES_PEER_ID) {
          message = this.getMessageWithReplies(message);
          const replies = message === null || message === void 0 ? void 0 : message.replies;
          if(!(replies && replies.pFlags.comments && replies.channel_id.toChatId() !== REPLIES_HIDDEN_CHANNEL_ID)) {
              return;
          }
      }
      return message;
  }

  getTypingKey(peerId, threadId) {
      return threadId ? `${peerId}_${threadId}` : peerId;
  }

  async setTyping(peerId, action, force, threadId) {
      var _a;
      if(threadId && !this.appPeersManager.isForum(peerId) && !this.appPeersManager.isBotforum(peerId)) {
          threadId = undefined;
      }
      if(this.appUgramManager.shouldSuppressTyping(action)) {
          return false;
      }
      const key = this.getTypingKey(peerId, threadId);
      let typing = this.typings[key];
      if((!typing && action._ === 'sendMessageCancelAction') ||
          !peerId ||
          !(await this.canSendToPeer(peerId)) ||
          peerId === this.appPeersManager.peerId ||
          // (!force && deepEqual(typing?.action, action))
          (!force && ((_a = typing === null || typing === void 0 ? void 0 : typing.action) === null || _a === void 0 ? void 0 : _a._) === action._) ||
          this.appPeersManager.isMonoforum(peerId)) {
          return Promise.resolve(false);
      }
      if(typing === null || typing === void 0 ? void 0 : typing.timeout) {
          clearTimeout(typing.timeout);
      }
      typing = this.typings[key] = {
          action
      };
      return this.apiManager.invokeApi('messages.setTyping', {
          peer: this.appPeersManager.getInputPeerById(peerId),
          action,
          top_msg_id: threadId ? getServerMessageId(threadId) : undefined
      }).finally(() => {
          if(typing === this.typings[key]) {
              typing.timeout = ctx.setTimeout(() => {
                  delete this.typings[key];
              }, 6000);
          }
      });
  }

  handleTypingBotforumUpdate(update) {
      const action = update.action;
      if(action._ !== 'sendMessageTextDraftAction')
          return;
      const peerId = update.user_id.toPeerId();
      const threadId = update.top_msg_id;
      const randomId = '' + action.random_id;
      if(!this.typingBotforumMessages.has(peerId))
          this.typingBotforumMessages.set(peerId, new Set);
      const existingRandomIds = this.typingBotforumMessages.get(peerId);
      if(!existingRandomIds.has(randomId)) {
          existingRandomIds.add(randomId);
          const generatedMessage = this.generateTypingBotforumMessage({peerId, threadId, action});
          const storages = [this.getHistoryStorage(peerId), this.getHistoryStorage(peerId, threadId)]
              .filter(Boolean);
          for(const storage of storages) {
              storage.history.unshift(generatedMessage.id);
          }
          const [message] = this.saveMessages([generatedMessage]);
          const storage = this.getHistoryMessagesStorage(peerId);
          this.pendingByRandomId[randomId] = {peerId, tempId: generatedMessage.id, threadId, storage};
          this.rootScope.dispatchEvent('history_append', {storageKey: storage.key, message});
      }
      else {
          const {tempId} = this.pendingByRandomId[randomId];
          const message = this.getMessageByPeer(peerId, tempId);
          if(message._ === 'message') {
              message.message = action.text.text;
              message.entities = action.text.entities;
              message.totalEntities = undefined;
          }
          this.saveMessages([message]);
          const storage = this.getHistoryMessagesStorage(peerId);
          this.rootScope.dispatchEvent('message_edit', {message, storageKey: storage.key, peerId, mid: tempId});
      }
      // Allow only one typing message per peer in case of misuse by bot
      for(const otherRandomId of existingRandomIds) {
          if(otherRandomId === randomId)
              continue;
          this.cancelPendingMessage(otherRandomId);
          this.deleteBotforumTypingMessageByRandomId(peerId, otherRandomId);
      }
  }

  generateTypingBotforumMessage({peerId, threadId, action}) {
      return {
          _: 'message',
          id: this.generateTempMessageId(peerId),
          from_id: this.appPeersManager.getOutputPeer(peerId),
          peer_id: this.appPeersManager.getOutputPeer(peerId),
          pFlags: {
              currentlyTyping: true
          },
          date: tsNow(true) + this.timeManager.getServerTimeOffset(),
          message: action.text.text,
          entities: action.text.entities,
          random_id: '' + action.random_id,
          reply_to: {
              _: 'messageReplyHeader',
              pFlags: {},
              reply_to_top_id: threadId,
              reply_to_msg_id: threadId
          }
      };
  }
}
