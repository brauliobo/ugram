import copy from '@helpers/object/copy';
import getServerMessageId from '@appManagers/utils/messageId/getServerMessageId';
import noop from '@helpers/noop';
import getStickerEffectThumb from '@appManagers/utils/stickers/getStickerEffectThumb';
import getMainGroupedMessage from '@appManagers/utils/messages/getMainGroupedMessage';
import {createPendingAfterRequestOptions, trackPendingAfterMessage} from '@appManagers/messages/shared';
import pickKeys from '@helpers/object/pickKeys';
import {
  getOfflineSafeAppConfig,
  getOfflineSafeConfig,
  sanitizeOutboxValue
} from '@/ugram/storage/offlineOutbox';

const SERIALIZABLE_FORWARD_OPTIONS = [
  'withMyScore', 'silent', 'scheduleDate', 'scheduleRepeatPeriod',
  'dropAuthor', 'dropCaptions', 'sendAsPeerId', 'threadId',
  'replyToMonoforumPeerId', 'confirmedPaymentResult'
];

export class MessagesForwardingAndSlowModeMixin {
  async forwardMessagesInner(options) {
      var _a, _b;
      let {peerId, fromPeerId, mids} = options;
      // delete options.replyToMsgId;
      // delete options.threadId;
      peerId = this.appPeersManager.getPeerMigratedTo(peerId) || peerId;
      mids = mids.slice().sort((a, b) => a - b);
      for(let i = 0, length = mids.length; i < length; ++i) {
          const mid = mids[i];
          const originalMessage = this.getMessageByPeer(fromPeerId, mid);
          if(originalMessage.pFlags.is_outgoing) { // this can happen when forwarding a changelog
              this.sendText({
                  peerId,
                  threadId: options.threadId,
                  sendAsPeerId: options.sendAsPeerId,
                  text: originalMessage.message,
                  entities: originalMessage.entities,
                  scheduleDate: options.scheduleDate,
                  silent: options.silent,
                  confirmedPaymentResult: options.confirmedPaymentResult
              });
              mids.splice(i--, 1);
              --length;
          }
      }
      if(!mids.length) {
          return Promise.resolve();
      }
      const config = await getOfflineSafeConfig(this.apiManager, this.appStateManager, this.rootScope);
      const forwardedCountMax = config.forwarded_count_max || 100;
      const overflowMids = mids.splice(forwardedCountMax, mids.length - forwardedCountMax);
      if(options.dropCaptions) {
          options.dropAuthor = true;
      }
      const groups = {};
      const newMids = [];
      const newMessages = mids.map((mid) => {
          var _a, _b, _c, _d;
          var _e;
          const originalMessage = this.getMessageByPeer(fromPeerId, mid);
          const message = this.generateOutgoingMessage(peerId, options);
          newMids.push(message.id);
          const keys = [
              'entities',
              'media'
              // 'reply_markup'
          ];
          const flags = [
              'invert_media'
          ];
          if(!options.dropAuthor) {
              message.fwd_from = this.generateForwardHeader(peerId, originalMessage);
              keys.push('views', 'forwards');
              if(((_a = message.fwd_from) === null || _a === void 0 ? void 0 : _a.from_name) && peerId === this.appPeersManager.peerId) {
                  delete message.from_id;
              }
          }
          if(!options.dropCaptions || !originalMessage.media) {
              keys.push('message');
          }
          const replyToMid = (_b = originalMessage.reply_to) === null || _b === void 0 ? void 0 : _b.reply_to_msg_id;
          const replyToMessageIdx = mids.indexOf(replyToMid);
          if(replyToMid && replyToMessageIdx !== -1) {
              const newReplyToMid = newMids[replyToMessageIdx];
              message.reply_to = {
                  _: 'messageReplyHeader',
                  reply_to_msg_id: newReplyToMid,
                  pFlags: {}
              };
              /* this.invokeAfterMessageIsSent(newReplyToMid, 'reply', async(originalMessage) => {
                message.reply_to.reply_to_msg_id = originalMessage.mid;
              }); */
          }
          keys.forEach((key) => {
              // @ts-ignore
              message[key] = copy(originalMessage[key]);
          });
          flags.forEach((key) => {
              // @ts-ignore
              message.pFlags[key] = originalMessage.pFlags[key];
          });
          const document = (_c = message.media) === null || _c === void 0 ? void 0 : _c.document;
          if(document) {
              const types = ['round', 'voice'];
              if(types.includes(document.type)) {
                  message.pFlags.media_unread = true;
              }
              if(document.sticker && !this.rootScope.premium) {
                  const effectThumb = getStickerEffectThumb(document);
                  if(effectThumb) {
                      message.media.pFlags.nopremium = true;
                  }
              }
          }
          if(originalMessage.grouped_id) {
              const group = (_d = groups[_e = originalMessage.grouped_id]) !== null && _d !== void 0 ? _d : (groups[_e] = {tempId: '' + ++this.groupedTempId, messages: []});
              group.messages.push(message);
          }
          if(originalMessage.restriction_reason) {
              message.restriction_reason = originalMessage.restriction_reason;
          }
          if(peerId === this.appPeersManager.peerId) {
              message.saved_peer_id = this.appPeersManager.getOutputPeer(fromPeerId);
          }
          return message;
      });
      for(const groupId in groups) {
          const group = groups[groupId];
          if(group.messages.length > 1) {
              group.messages.forEach((message) => {
                  message.grouped_id = group.tempId;
              });
              // * save factcheck to new message
              const originalMainMessage = getMainGroupedMessage(this.getMessagesByGroupedId(groupId));
              const message = getMainGroupedMessage(group.messages);
              if(originalMainMessage.factcheck) {
                  message.factcheck = originalMainMessage.factcheck;
              }
          }
      }
      newMessages.forEach((message) => {
          this.beforeMessageSending(message, {
              isScheduled: !!options.scheduleDate || undefined,
              sequential: true,
              threadId: message.peerId === this.appPeersManager.peerId ? fromPeerId : undefined,
              confirmedPaymentResult: options.confirmedPaymentResult
          });
      });
      const paidStars = options.confirmedPaymentResult ? ((_a = options.confirmedPaymentResult) === null || _a === void 0 ? void 0 : _a.starsAmount) * mids.length : undefined;
      if(this.isOffline()) {
          const outboxItem = await this.getOfflineOutbox().enqueue({
              kind: 'forward_messages',
              peerId,
              threadId: options.threadId,
              randomId: newMessages[0]?.random_id,
              tempMid: newMessages[0]?.id,
              payload: {
                  peerId,
                  fromPeerId,
                  mids: [...mids],
                  randomIds: newMessages.map((m) => m.random_id),
                  tempMids: newMessages.map((m) => m.id),
                  isScheduled: !!options.scheduleDate,
                  options: pickKeys(options, SERIALIZABLE_FORWARD_OPTIONS),
                  messageSnapshots: newMessages.map((m) => sanitizeOutboxValue(m))
              }
          });
          newMessages.forEach((m) => {
              m.offlineOutboxId = outboxItem.id;
              m.promise?.resolve?.();
          });
          if(overflowMids.length) {
              return this.forwardMessages(Object.assign(Object.assign({}, options), {peerId, fromPeerId, mids: overflowMids}));
          }
          return;
      }
      const sendNow = () => {
          const sentRequestOptions = createPendingAfterRequestOptions(this.pendingAfterMsgs, peerId);
          const apiPromise = this.apiManager.invokeApiAfter('messages.forwardMessages', {
              from_peer: this.appPeersManager.getInputPeerById(fromPeerId),
              id: mids.map((mid) => getServerMessageId(mid)),
              random_id: newMessages.map((message) => message.random_id),
              to_peer: this.appPeersManager.getInputPeerById(peerId),
              with_my_score: options.withMyScore,
              silent: options.silent,
              schedule_date: options.scheduleDate,
              schedule_repeat_period: options.scheduleRepeatPeriod || undefined,
              drop_author: options.dropAuthor,
              drop_media_captions: options.dropCaptions,
              send_as: options.sendAsPeerId ? this.appPeersManager.getInputPeerById(options.sendAsPeerId) : undefined,
              top_msg_id: options.threadId ? this.appMessagesIdsManager.generateMessageId(options.threadId) : undefined,
              allow_paid_stars: paidStars,
              reply_to: this.getInputReplyTo({
                  peerId,
                  replyToMonoforumPeerId: options.replyToMonoforumPeerId,
                  replyToMsgId: this.appPeersManager.isBotforum(peerId) ? options.threadId : undefined
              })
          }, sentRequestOptions);
          return trackPendingAfterMessage(this.pendingAfterMsgs, peerId, sentRequestOptions, apiPromise);
      };
      const send = () => this.enqueueSlowModeSend({
          peerId,
          messages: newMessages,
          scheduleDate: options.scheduleDate,
          execute: sendNow
      }).then((updates) => {
          var _a;
          if(!updates) {
              return;
          }
          this.log('forwardMessages updates:', updates);
          this.apiUpdatesManager.processUpdateMessage(updates);
          this.apiUpdatesManager.processPaidMessageUpdate({
              paidStars,
              wereStarsReserved: (_a = options.confirmedPaymentResult) === null || _a === void 0 ? void 0 : _a.canUndo
          });
      }, (error) => {
          var _a;
          const repayRequest = this.repayRequestHandler.tryRegisterRequest({
              error,
              messageCount: newMessages.length,
              paidStars,
              repayCallback: (override) => {
                  newMessages.forEach(message => {
                      this.cancelPendingMessage(message.random_id);
                  });
                  this.forwardMessagesInner(Object.assign(Object.assign(Object.assign({}, options), {mids}), override));
              },
              wereStarsReserved: (_a = options.confirmedPaymentResult) === null || _a === void 0 ? void 0 : _a.canUndo
          });
          this.onMessagesSendError(newMessages, error, repayRequest);
          throw error;
      });
      const cancel = () => {
          newMessages.forEach(message => this.cancelPendingMessage(message.random_id));
      };
      if((_b = options.confirmedPaymentResult) === null || _b === void 0 ? void 0 : _b.canUndo) {
          this.paidMessagesQueue.add(peerId, {
              send: () => void send(),
              cancel
          });
          if(overflowMids.length)
              this.forwardMessages(Object.assign(Object.assign({}, options), {peerId,
                  fromPeerId, mids: overflowMids}));
          return;
      }
      const promises = [send()];
      if(overflowMids.length) {
          promises.push(this.forwardMessages(Object.assign(Object.assign({}, options), {peerId,
              fromPeerId, mids: overflowMids})));
      }
      return Promise.all(promises).then(noop);
  }

  async forwardMessages(options) {
      options = Object.assign(Object.assign({}, options), {mids: options.mids.filter((mid) => (!this.isEphemeralMessageId(mid) &&
              !this.isEphemeralMessage(this.getMessageByPeer(options.fromPeerId, mid))))});
      if(!options.mids.length) {
          return;
      }
      if(options.replyToMsgId &&
          (this.isEphemeralMessageId(options.replyToMsgId) ||
              this.isEphemeralMessage(this.getMessageByPeer(options.peerId, options.replyToMsgId)))) {
          return;
      }
      await this.checkSendOptions(options);
      const {peerId, fromPeerId, mids} = options;
      const channelId = this.appPeersManager.isChannel(fromPeerId) ? fromPeerId.toChatId() : undefined;
      const splitted = this.appMessagesIdsManager.splitMessageIdsByChannels(mids, channelId);
      const promises = splitted.map(([_channelId, {mids}]) => {
          return this.forwardMessagesInner(Object.assign(Object.assign({}, options), {peerId, fromPeerId: _channelId ? channelId.toPeerId(true) : this.getMessageByPeer(fromPeerId, mids[0]).peerId, mids}));
      });
      return Promise.all(promises).then(noop);
  }

  canForward(message) {
      var _a;
      return (message === null || message === void 0 ? void 0 : message._) === 'message' &&
          !this.isEphemeralMessage(message) &&
          !message.pFlags.noforwards &&
          !((_a = message.media) === null || _a === void 0 ? void 0 : _a.ttl_seconds) &&
          !this.appPeersManager.noForwards(message.peerId);
  }

  cantForwardDeleteMids(storageKey, mids) {
      const storage = this.getMessagesStorage(storageKey);
      let cantForward = !mids.length, cantDelete = !mids.length;
      for(const mid of mids) {
          const message = this.getMessageFromStorage(storage, mid);
          if(!cantForward) {
              cantForward = !this.canForward(message);
          }
          if(!cantDelete) {
              cantDelete = !this.canDeleteMessage(message);
          }
          if(cantForward && cantDelete)
              break;
      }
      return {cantForward, cantDelete};
  }

  getSlowModePeerInfo(peerId) {
      if(!peerId || !peerId.isAnyChat()) {
          return {waitUntilMs: 0, cooldownMs: 0};
      }
      const chatId = peerId.toChatId();
      const chat = this.appChatsManager && typeof this.appChatsManager.getChat === 'function' ?
          this.appChatsManager.getChat(chatId) :
          undefined;
      if(chat && (chat.admin_rights || (chat.pFlags && chat.pFlags.creator))) {
          return {waitUntilMs: 0, cooldownMs: 0};
      }
      const chatFull = this.appProfileManager && typeof this.appProfileManager.getCachedFullChat === 'function' ?
          this.appProfileManager.getCachedFullChat(chatId) :
          undefined;
      if(!chatFull) {
          return {waitUntilMs: 0, cooldownMs: 0};
      }
      const slowmodeSeconds = Number(chatFull.slowmode_seconds) || 0;
      const nextSendDate = Number(chatFull.slowmode_next_send_date) || 0;
      if(!slowmodeSeconds && !(chat && chat.pFlags && chat.pFlags.slowmode_enabled)) {
          return {waitUntilMs: 0, cooldownMs: 0};
      }
      return {
          waitUntilMs: nextSendDate > 0 ? nextSendDate * 1000 : 0,
          cooldownMs: slowmodeSeconds > 0 ? slowmodeSeconds * 1000 : 0
      };
  }

  handleSlowModeQueueUpdate(peerId, queueKey, sendAtMs, position) {
      const messages = this.slowModeMessagesByKey.get(queueKey);
      if(!messages || !messages.length) {
          return;
      }
      for(const message of messages) {
          if(sendAtMs > 0) {
              message.slowModeSendAt = sendAtMs;
              message.slowModeQueuePosition = position;
          }
          else {
              delete message.slowModeSendAt;
              delete message.slowModeQueuePosition;
          }
          if(this.rootScope && typeof this.rootScope.dispatchEvent === 'function') {
              this.rootScope.dispatchEvent('slowmode_queue_update', {
                  peerId,
                  mid: message.mid,
                  sendAtMs,
                  position
              });
          }
      }
  }

  enqueueSlowModeSend({peerId, messages, scheduleDate, execute}) {
      if(scheduleDate || !peerId || !peerId.isAnyChat()) {
          return execute();
      }
      const messageList = (messages || []).filter(Boolean);
      const queueKey = messageList[0] ? messageList[0].random_id : undefined;
      if(queueKey !== undefined && queueKey !== null) {
          this.slowModeMessagesByKey.set(queueKey, messageList);
          for(const msg of messageList) {
              if(msg.random_id !== undefined && msg.random_id !== null) {
                  this.slowModeKeyByRandomId.set(msg.random_id, queueKey);
              }
          }
      }
      const {waitUntilMs} = this.getSlowModePeerInfo(peerId);
      return this.slowModeQueue.enqueue({
          peerId,
          key: queueKey,
          waitUntilMs,
          getCooldownMs: () => this.getSlowModePeerInfo(peerId).cooldownMs,
          execute
      }).finally(() => {
          if(queueKey !== undefined && queueKey !== null) {
              this.slowModeMessagesByKey.delete(queueKey);
              for(const msg of messageList) {
                  if(this.slowModeKeyByRandomId.get(msg.random_id) === queueKey) {
                      this.slowModeKeyByRandomId.delete(msg.random_id);
                  }
              }
          }
      });
  }

  cancelSlowModeMessage(peerId, randomId) {
      if(!this.slowModeQueue) {
          return;
      }
      const queueKey = this.slowModeKeyByRandomId.get(randomId) || randomId;
      this.slowModeKeyByRandomId.delete(randomId);
      const messages = this.slowModeMessagesByKey.get(queueKey);
      if(messages && messages.length > 1) {
          const remaining = messages.filter((msg) => msg.random_id !== randomId);
          if(remaining.length) {
              this.slowModeMessagesByKey.set(queueKey, remaining);
              return;
          }
      }
      this.slowModeQueue.cancel(peerId, queueKey);
      this.slowModeMessagesByKey.delete(queueKey);
  }

  updateSlowModeOnNewMessage(message) {
      const {peerId} = message;
      if(message.pFlags.out && !peerId.isUser()) {
          const chatId = peerId.toChatId();
          this.appProfileManager.modifyCachedFullChat(chatId, (chatFull) => {
              const chat = this.appChatsManager.getChat(chatId);
              if(!(chatFull.slowmode_seconds && !chat.admin_rights && !(chat.pFlags && chat.pFlags.creator))) {
                  return false;
              }
              chatFull.slowmode_next_send_date = message.date + chatFull.slowmode_seconds;
          });
      }
  }

  updateNoForwardsOnNewMessage(message) {
      const action = message.action;
      if((action === null || action === void 0 ? void 0 : action._) !== 'messageActionNoForwardsToggle') {
          return;
      }
      this.appProfileManager.modifyCachedFullUser(message.peerId.toUserId(), (userFull) => {
          const {pFlags} = userFull;
          if(action.new_value) {
              if(message.pFlags.out) {
                  pFlags.noforwards_my_enabled = true;
              }
              else {
                  pFlags.noforwards_peer_enabled = true;
              }
          }
          else {
              delete pFlags.noforwards_my_enabled;
              delete pFlags.noforwards_peer_enabled;
          }
      });
  }

  hasOutgoingMessage(peerId) {
      for(const randomId in this.pendingByRandomId) {
          if(this.pendingByRandomId[randomId].peerId === peerId) {
              return true;
          }
      }
      return false;
  }

  canSendToPeer(peerId, threadId, action = 'send_messages') {
      const restricted = this.appPeersManager.isPeerRestricted(peerId);
      if(restricted instanceof Promise) {
          return this.fetchCanSendToPeer(peerId, threadId, action);
      }
      if(restricted) {
          return false;
      }
      const appConfig = getOfflineSafeAppConfig(this.apiManager, this.appStateManager, this.rootScope);
      if(appConfig instanceof Promise || (appConfig && appConfig.freeze_since_date)) {
          return this.fetchCanSendToPeer(peerId, threadId, action);
      }
      return this.canSendToPeerFromCache(peerId, threadId, action);
  }

  canSendToPeerFromCache(peerId, threadId, action = 'send_messages') {
      var _a;
      if(peerId.isAnyChat()) {
          const chatId = peerId.toChatId();
          if(threadId) {
              const topic = this.dialogsStorage.getForumTopic(peerId, threadId);
              if(((_a = topic === null || topic === void 0 ? void 0 : topic.pFlags) === null || _a === void 0 ? void 0 : _a.closed) && !this.dialogsStorage.canManageTopic(topic)) {
                  return false;
              }
          }
          return this.appChatsManager.hasRights(chatId, action, undefined, !!threadId);
      }
      return this.appUsersManager.canSendToUser(peerId);
  }

  async fetchCanSendToPeer(peerId, threadId, action = 'send_messages') {
      if(await this.appPeersManager.isPeerRestricted(peerId)) {
          return false;
      }
      const appConfig = await getOfflineSafeAppConfig(this.apiManager, this.appStateManager, this.rootScope);
      if(appConfig.freeze_since_date) {
          const username = appConfig.freeze_appeal_url.split('/').pop();
          const peer = await this.appUsersManager.resolveUsername(username);
          return peerId === peer.id.toPeerId(peer._ !== 'user');
      }
      return this.canSendToPeerFromCache(peerId, threadId, action);
  }

  sendQueuedPaidMessages(peerId) {
      this.paidMessagesQueue.sendFor(peerId);
  }

  cancelQueuedPaidMessages(peerId) {
      this.paidMessagesQueue.cancelFor(peerId);
  }

  confirmRepayRequest(requestId, confirmedPaymentResult) {
      this.repayRequestHandler.confirmRepayRequest(requestId, confirmedPaymentResult);
  }

  cancelRepayRequest(requestId) {
      this.repayRequestHandler.cancelRepayRequest(requestId);
  }

  saveDefaultSendAs(peerId, sendAsPeerId) {
      this.appProfileManager.modifyCachedFullChat(peerId.toChatId(), (channelFull) => {
          channelFull.default_send_as = this.appPeersManager.getOutputPeer(sendAsPeerId);
      });
      return this.apiManager.invokeApi('messages.saveDefaultSendAs', {
          peer: this.appPeersManager.getInputPeerById(peerId),
          send_as: this.appPeersManager.getInputPeerById(sendAsPeerId)
      });
  }

  async replayOfflineForwardMessages(item) {
      const {peerId, fromPeerId, mids = [], randomIds = [], tempMids = [], options = {}, messageSnapshots = []} = item.payload;
      if(!mids.length) {
          return;
      }
      const storage = options.scheduleDate ? this.getScheduledMessagesStorage(peerId) : this.getHistoryMessagesStorage(peerId);
      const messages = tempMids.map((tempMid, idx) => this.getMessageFromStorage(storage, tempMid) || messageSnapshots[idx]).filter(Boolean);
      const paidStars = options.confirmedPaymentResult ? options.confirmedPaymentResult.starsAmount * mids.length : undefined;
      const sendNow = () => {
          const sentRequestOptions = createPendingAfterRequestOptions(this.pendingAfterMsgs, peerId);
          const apiPromise = this.apiManager.invokeApiAfter('messages.forwardMessages', {
              from_peer: this.appPeersManager.getInputPeerById(fromPeerId),
              id: mids.map((mid) => getServerMessageId(mid)),
              random_id: randomIds,
              to_peer: this.appPeersManager.getInputPeerById(peerId),
              with_my_score: options.withMyScore,
              silent: options.silent,
              schedule_date: options.scheduleDate,
              schedule_repeat_period: options.scheduleRepeatPeriod || undefined,
              drop_author: options.dropAuthor,
              drop_media_captions: options.dropCaptions,
              send_as: options.sendAsPeerId ? this.appPeersManager.getInputPeerById(options.sendAsPeerId) : undefined,
              top_msg_id: options.threadId ? this.appMessagesIdsManager.generateMessageId(options.threadId) : undefined,
              allow_paid_stars: paidStars,
              reply_to: this.getInputReplyTo({
                  peerId,
                  replyToMonoforumPeerId: options.replyToMonoforumPeerId,
                  replyToMsgId: this.appPeersManager.isBotforum(peerId) ? options.threadId : undefined
              })
          }, sentRequestOptions);
          return trackPendingAfterMessage(this.pendingAfterMsgs, peerId, sentRequestOptions, apiPromise);
      };
      const updates = await this.enqueueSlowModeSend({
          peerId,
          messages,
          scheduleDate: options.scheduleDate,
          execute: sendNow
      });
      if(updates) {
          this.apiUpdatesManager.processUpdateMessage(updates);
          this.apiUpdatesManager.processPaidMessageUpdate({
              paidStars,
              wereStarsReserved: options.confirmedPaymentResult?.canUndo
          });
      }
  }
}
