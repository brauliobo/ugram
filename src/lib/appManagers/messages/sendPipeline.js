import deferredPromise from '@helpers/cancellablePromise';
import tsNow from '@helpers/tsNow';
import {randomLong} from '@helpers/random';
import {TOPIC_COLORS, GENERAL_TOPIC_ID} from '@appManagers/constants';
import assumeType from '@helpers/assumeType';
import copy from '@helpers/object/copy';
import forEachReverse from '@helpers/array/forEachReverse';
import getServerMessageId from '@appManagers/utils/messageId/getServerMessageId';
import defineNotNumerableProperties from '@helpers/object/defineNotNumerableProperties';
import noop from '@helpers/noop';
import makeError from '@helpers/makeError';
import getMessageThreadId from '@appManagers/utils/messages/getMessageThreadId';
import formatStarsAmount from '@appManagers/utils/payments/formatStarsAmount';
import {makeMessageMediaInputForSuggestedPost} from '@appManagers/utils/messages/makeMessageMediaInput';
import {isTempId} from '@appManagers/utils/messages/isTempId';
import fitSymbols from '@helpers/string/fitSymbols';
import {TOPIC_TITLE_DEFAULT, TOPIC_TITLE_MAX_LENGTH, DO_NOT_SEND_MESSAGES, SEND_MESSAGES_TO_PAID_QUEUE, processAfter, SUGGESTED_POST_MIN_THRESHOLD_SECONDS} from '@appManagers/messages/shared';

const LOCAL_ENTITIES = new Set([
  'messageEntityLinebreak',
  'messageEntityCaret',
  'messageEntityHighlight',
  'messageEntityBotCommand',
  'messageEntityTimestamp'
]);

export class MessagesSendPipelineMixin {
  getInputEntities(entities) {
      const sendEntities = copy(entities);
      forEachReverse(sendEntities, (entity, idx, arr) => {
          if(LOCAL_ENTITIES.has(entity._)) {
              arr.splice(idx, 1);
          }
          else if(entity._ === 'messageEntityMentionName') {
              entity._ = 'inputMessageEntityMentionName';
              entity.user_id = this.appUsersManager.getUserInput(entity.user_id);
          }
      });
      if(!sendEntities.length) {
          return;
      }
      return sendEntities;
  }

  invokeAfterMessageIsSent(tempId, callbackName, callback) {
      var _a;
      var _b;
      const finalize = (_a = (_b = this.tempFinalizeCallbacks)[tempId]) !== null && _a !== void 0 ? _a : (_b[tempId] = {});
      let obj = finalize[callbackName];
      if(!obj) {
          obj = finalize[callbackName] = {deferred: deferredPromise()};
          void obj.deferred.catch(noop);
      }
      obj.callback = callback;
      return obj.deferred;
  }

  takeTempFinalizeCallbacks(tempId) {
      const callbacks = this.tempFinalizeCallbacks[tempId];
      delete this.tempFinalizeCallbacks[tempId];
      return callbacks;
  }

  rejectPendingMessageCallbacks(tempId, error) {
      var _a;
      const callbacks = this.takeTempFinalizeCallbacks(tempId);
      if(!callbacks) {
          return;
      }
      for(const name in callbacks) {
          (_a = callbacks[name].deferred) === null || _a === void 0 ? void 0 : _a.reject(error);
      }
  }

  getMonoforumThreadId(peerId, savedPeerId) {
      return savedPeerId && this.appPeersManager.isMonoforum(peerId) ? this.appPeersManager.getPeerId(savedPeerId) : undefined;
  }

  getInputReplyTo(options) {
      if(options.replyToStoryId) {
          return {
              _: 'inputReplyToStory',
              story_id: options.replyToStoryId,
              peer: this.appPeersManager.getInputPeerById(options.peerId)
          };
      }
      else if(options.replyToMsgId) {
          const replyMessage = this.getMessageByPeer(options.peerId, options.replyToMsgId);
          if(this.isEphemeralMessage(replyMessage)) {
              return {
                  _: 'inputReplyToEphemeralMessage',
                  id: replyMessage.ephemeral_id
              };
          }
          if(this.isEphemeralMessageId(options.replyToMsgId)) {
              return;
          }
          return Object.assign({_: 'inputReplyToMessage', monoforum_peer_id: this.appPeersManager.canManageDirectMessages(options.peerId) && options.replyToMonoforumPeerId ?
                  this.appPeersManager.getInputPeerById(options.replyToMonoforumPeerId) :
                  undefined, reply_to_msg_id: getServerMessageId(options.replyToMsgId), reply_to_peer_id: options.replyToPeerId && this.appPeersManager.getInputPeerById(options.replyToPeerId), top_msg_id: options.threadId ? getServerMessageId(options.threadId) : undefined, poll_option: options.replyToPollOption}, (options.replyToQuote && {
              quote_text: options.replyToQuote.text,
              quote_entities: options.replyToQuote.entities,
              quote_offset: options.replyToQuote.offset
          }));
      }
      else if(this.appPeersManager.canManageDirectMessages(options.peerId) && options.replyToMonoforumPeerId) {
          return {
              _: 'inputReplyToMonoForum',
              monoforum_peer_id: this.appPeersManager.getInputPeerById(options.replyToMonoforumPeerId)
          };
      }
  }

  checkSendOptions(options) {
      var _a;
      this.stripStaleEphemeralReply(options);
      const {peerId} = options;
      if(this.appPeersManager.isBotforum(peerId) &&
          this.appPeersManager.canManageBotforumTopics(peerId) &&
          !options.replyToMsgId &&
          (!options.threadId || isTempId(options.threadId))) {
          options.threadId = undefined;
          const pendingTopic = this.getPendingOrCreateBotforumTopic({peerId, title: fitSymbols(options.text || TOPIC_TITLE_DEFAULT, TOPIC_TITLE_MAX_LENGTH)});
          if(!options.replyToMsgId) {
              options.replyToMsgId = pendingTopic.tempId;
              pendingTopic.beforeMessageSendCallbacks.push(() => {
                  var _a;
                  options.replyToMsgId = pendingTopic.newId;
                  if(((_a = options.replyTo) === null || _a === void 0 ? void 0 : _a._) === 'inputReplyToMessage')
                      options.replyTo.reply_to_msg_id = pendingTopic.newId;
              });
          }
      }
      if(options.threadId && !options.replyToMsgId) {
          options.replyToMsgId = options.threadId;
      }
      (_a = options.replyTo) !== null && _a !== void 0 ? _a : (options.replyTo = this.getInputReplyTo(options));
      // if(options.scheduleDate) {
      //   const minTimestamp = (Date.now() / 1000 | 0) + 10;
      //   if(options.scheduleDate <= minTimestamp) {
      //     delete options.scheduleDate;
      //   }
      // }
      // * make sure every sending method is awaiting the same promises
      return this.getCommonThingsForSending();
  }

  beforeMessageSending(message, options = {}) {
      const messageId = message.id;
      const peerId = this.getMessagePeer(message);
      const storage = options.isScheduled ? this.getScheduledMessagesStorage(peerId) : this.getHistoryMessagesStorage(peerId);
      const monoforumThreadId = this.getMonoforumThreadId(peerId, message.saved_peer_id);
      message.storageKey = storage.key;
      const callbacks = [];
      if(options.isScheduled && !options.noOutgoingMessage) {
          // if(!options.isGroupedItem) {
          this.saveMessages([message], {storage, isScheduled: true, isOutgoing: true});
          callbacks.push(() => {
              this.rootScope.dispatchEvent('scheduled_new', message);
          });
      }
      else if(!options.noOutgoingMessage) {
          /* if(options.threadId && this.threadsStorage[peerId]) {
            delete this.threadsStorage[peerId][options.threadId];
          } */
          const storages = [
              this.getHistoryStorage(peerId),
              options.threadId ? this.getHistoryStorage(peerId, options.threadId) : undefined
          ].filter(Boolean);
          for(const storage of storages) {
              storage.history.unshift(messageId);
          }
          this.saveMessages([message], {storage, isOutgoing: true});
          this.setDialogTopMessage(message);
          this.updateMessageContextForInserting(message);
          if(options.threadId) {
              const dialog = this.dialogsStorage.getAnyDialog(peerId, options.threadId);
              if(dialog) {
                  this.setDialogTopMessage(message, dialog);
              }
          }
          if(monoforumThreadId) {
              this.monoforumDialogsStorage.checkLastMessageForExistingDialog(message);
          }
          callbacks.push(() => {
              this.rootScope.dispatchEvent('history_append', {storageKey: storage.key, message});
              // storages.forEach((historyStorage) => {
              //   this.rootScope.dispatchEvent('history_append', {storageKey: historyStorage.key, message});
              // });
          });
      }
      let pending;
      if(!options.noOutgoingMessage) {
          pending = this.pendingByRandomId[message.random_id] = {
              peerId,
              tempId: messageId,
              threadId: options.threadId,
              storage,
              sequential: options.sequential
          };
          if(!options.isScheduled) {
              this.pendingTopMsgs[peerId] = messageId;
              if(options.threadId) {
                  this.pendingTopMsgs[`${peerId}_${options.threadId}`] = messageId;
              }
          }
      }
      if(message.reactions) {
          const reaction = message.reactions.results[0].reaction;
          this.invokeAfterMessageIsSent(messageId, 'reactions', (message) => {
              return this.appReactionsManager.sendReaction({message, reaction});
          });
      }
      if(!options.isGroupedItem && message.send) {
          callbacks.push(() => {
              var _a;
              if(options.clearDraft) {
                  this.appDraftsManager.clearDraft({
                      peerId,
                      threadId: options.threadId,
                      monoforumThreadId
                  });
              }
              if(DO_NOT_SEND_MESSAGES)
                  return;
              if(this.pendingNewBotforumTopics[peerId] && !options.threadId) {
                  this.pendingNewBotforumTopics[peerId].messageSendCallbacks.push(() => {
                      message.send();
                  });
              }
              else if(SEND_MESSAGES_TO_PAID_QUEUE || ((_a = options.confirmedPaymentResult) === null || _a === void 0 ? void 0 : _a.canUndo)) {
                  this.paidMessagesQueue.add(peerId, {
                      send: () => { var _a; return void ((_a = message === null || message === void 0 ? void 0 : message.send) === null || _a === void 0 ? void 0 : _a.call(message)); },
                      cancel: () => void this.cancelPendingMessage(message === null || message === void 0 ? void 0 : message.random_id)
                  });
              }
              else {
                  message.send();
              }
          });
      }
      if(callbacks.length) {
          (options.processAfter || processAfter)(() => {
              for(const callback of callbacks) {
                  callback();
              }
          });
      }
      return pending;
  }

  generateStandaloneOutgoingMessage(peerId) {
      const message = this.generateOutgoingMessage(peerId, {});
      this.saveMessage(message, {storage: new Map()});
      return message;
  }

  generateOutgoingMessage(peerId, options) {
      var _a, _b, _c, _d, _e;
      let postAuthor;
      const isBroadcast = this.appPeersManager.isBroadcast(peerId);
      if(isBroadcast) {
          const chat = this.appPeersManager.getPeer(peerId);
          if(chat.pFlags.signatures) {
              const user = this.appUsersManager.getSelf();
              const fullName = user.first_name + (user.last_name ? ' ' + user.last_name : '');
              postAuthor = fullName;
          }
      }
      let topMessage;
      if(options.threadId && !this.appPeersManager.isForum(peerId) && !this.appPeersManager.isBotforum(peerId)) {
          const historyStorage = this.getHistoryStorage(peerId, options.threadId);
          topMessage = historyStorage.history.first[0];
      }
      let media;
      if((_a = options.suggestedPost) === null || _a === void 0 ? void 0 : _a.changeMid) {
          const changingMessage = this.getMessageByPeer(peerId, options.suggestedPost.changeMid);
          if((changingMessage === null || changingMessage === void 0 ? void 0 : changingMessage._) === 'message' && makeMessageMediaInputForSuggestedPost(changingMessage.media)) {
              media = changingMessage.media;
          }
      }
      let fromId;
      if(this.appPeersManager.isMonoforum(peerId) && this.appPeersManager.canManageDirectMessages(peerId)) {
          const chat = this.appChatsManager.getChat(peerId.toChatId());
          const linkedChannelId = (chat === null || chat === void 0 ? void 0 : chat._) === 'channel' && ((_b = chat === null || chat === void 0 ? void 0 : chat.pFlags) === null || _b === void 0 ? void 0 : _b.monoforum) && ((_d = (_c = chat === null || chat === void 0 ? void 0 : chat.linked_monoforum_id) === null || _c === void 0 ? void 0 : _c.toPeerId) === null || _d === void 0 ? void 0 : _d.call(_c, true)) || undefined;
          fromId = this.appPeersManager.getOutputPeer(linkedChannelId);
      }
      else {
          fromId = options.sendAsPeerId ? this.appPeersManager.getOutputPeer(options.sendAsPeerId) : this.generateFromId(peerId);
      }
      const message = {
          _: 'message',
          id: this.generateTempMessageId(peerId, topMessage),
          from_id: fromId,
          peer_id: this.appPeersManager.getOutputPeer(peerId),
          post_author: postAuthor,
          pFlags: this.generateFlags(peerId),
          date: options.scheduleDate || (tsNow(true) + this.timeManager.getServerTimeOffset()),
          message: '',
          grouped_id: options.groupId,
          random_id: randomLong(),
          reply_to: this.generateReplyHeader(peerId, options.replyTo),
          via_bot_id: options.viaBotId,
          reply_markup: options.replyMarkup,
          replies: this.generateReplies(peerId, options.replyTo),
          views: isBroadcast && 1,
          pending: true,
          effect: options.effect,
          paid_message_stars: ((_e = options.confirmedPaymentResult) === null || _e === void 0 ? void 0 : _e.starsAmount) || undefined,
          schedule_repeat_period: options.scheduleRepeatPeriod || undefined,
          saved_peer_id: options.replyToMonoforumPeerId ? this.appPeersManager.getOutputPeer(options.replyToMonoforumPeerId) : (peerId === this.appPeersManager.peerId ? this.appPeersManager.getOutputPeer(this.appPeersManager.peerId) : undefined),
          media,
          suggested_post: options.suggestedPost ? {
              _: 'suggestedPost',
              pFlags: {},
              price: options.suggestedPost.stars ? formatStarsAmount(options.suggestedPost.stars) : undefined,
              schedule_date: options.suggestedPost.timestamp && options.suggestedPost.timestamp >= tsNow(true) + SUGGESTED_POST_MIN_THRESHOLD_SECONDS ?
                  options.suggestedPost.timestamp :
                  undefined
          } : undefined
      };
      defineNotNumerableProperties(message, ['send', 'promise']);
      if(options.groupId === undefined) {
          message.promise = deferredPromise();
      }
      if(options.savedReaction) {
          message.reactions = {
              _: 'messageReactions',
              pFlags: {
                  reactions_as_tags: true
              },
              results: options.savedReaction.map((reaction) => {
                  return {
                      _: 'reactionCount',
                      count: 1,
                      reaction,
                      chosen_order: 0
                  };
              })
          };
      }
      return message;
  }

  generateTopicCreatedServiceMessage({peerId, title}) {
      const iconColor = TOPIC_COLORS[Math.floor(Math.random() * TOPIC_COLORS.length)];
      const message = {
          _: 'messageService',
          pFlags: {
              out: true,
              reactions_are_possible: true
          },
          id: this.generateTempMessageId(peerId),
          random_id: randomLong(),
          from_id: this.appPeersManager.getOutputPeer(this.rootScope.myId),
          peer_id: this.appPeersManager.getOutputPeer(peerId),
          date: tsNow(true) + this.timeManager.getServerTimeOffset(),
          pending: true,
          action: {
              _: 'messageActionTopicCreate',
              pFlags: {
                  title_missing: true
              },
              title: title,
              icon_color: iconColor
          }
      };
      return message;
  }

  generateReplyHeader(peerId, replyTo) {
      var _a;
      if(!replyTo) {
          return;
      }
      if(replyTo._ === 'inputReplyToMonoForum') {
          return;
      }
      if(replyTo._ === 'inputReplyToStory') {
          return {
              _: 'messageReplyStoryHeader',
              story_id: replyTo.story_id,
              peer: this.appPeersManager.getOutputPeer(this.appPeersManager.getPeerId(replyTo.peer))
          };
      }
      if(replyTo._ === 'inputReplyToEphemeralMessage') {
          const originalMessage = this.getEphemeralMessage(peerId, replyTo.id);
          if(!originalMessage) {
              return;
          }
          return {
              _: 'messageReplyHeader',
              pFlags: {
                  reply_to_ephemeral: true
              },
              reply_to_msg_id: originalMessage.mid
          };
      }
      const replyWillBeInPeerId = peerId;
      const replyToPeerId = this.appPeersManager.getPeerId(replyTo.reply_to_peer_id);
      if(replyToPeerId) {
          peerId = replyToPeerId;
      }
      const channelId = this.appPeersManager.isChannel(peerId) ? peerId.toChatId() : undefined;
      const isForum = this.appPeersManager.isForum(peerId);
      const isBotforum = this.appPeersManager.isBotforum(peerId);
      const replyToMsgId = this.appMessagesIdsManager.generateMessageId(replyTo.reply_to_msg_id, channelId);
      let replyToTopId = replyTo.top_msg_id ? this.appMessagesIdsManager.generateMessageId(replyTo.top_msg_id, channelId) : undefined;
      const originalMessage = this.getMessageByPeer(peerId, replyToMsgId);
      if(isForum && !replyToTopId && originalMessage) {
          replyToTopId = getMessageThreadId(originalMessage, {isForum: true});
      }
      if(isBotforum && !replyToTopId && originalMessage && getMessageThreadId(originalMessage, {isBotforum: true})) {
          replyToTopId = getMessageThreadId(originalMessage, {isBotforum: true});
      }
      const header = {
          _: 'messageReplyHeader',
          pFlags: {},
          reply_to_msg_id: replyToMsgId || replyToTopId,
          poll_option: replyTo.poll_option
      };
      if(replyToTopId && ((isForum && GENERAL_TOPIC_ID !== replyToTopId) || isBotforum)) {
          header.pFlags.forum_topic = true;
      }
      if(replyToTopId && header.reply_to_msg_id !== replyToTopId) {
          header.reply_to_top_id = replyToTopId;
      }
      if(replyTo.quote_text) {
          header.quote_text = replyTo.quote_text;
          header.quote_entities = replyTo.quote_entities;
          header.quote_offset = replyTo.quote_offset;
          header.pFlags.quote = true;
      }
      if(replyToPeerId) {
          if(replyToPeerId.isUser() || !this.appPeersManager.isPeerPublic(replyToPeerId)) {
              delete header.reply_to_msg_id;
              (_a = header.quote_text) !== null && _a !== void 0 ? _a : (header.quote_text = originalMessage.message);
          }
          else {
              header.reply_to_peer_id = this.appPeersManager.getOutputPeer(replyToPeerId);
          }
      }
      header.reply_media = originalMessage === null || originalMessage === void 0 ? void 0 : originalMessage.media;
      if(originalMessage && replyWillBeInPeerId !== originalMessage.peerId) {
          header.reply_from = this.generateForwardHeader(peerId, originalMessage, true);
      }
      return header;
  }

  generateReplies(peerId, replyTo) {
      let replies;
      if(this.appPeersManager.isBroadcast(peerId)) {
          const channelFull = this.appProfileManager.getCachedFullChat(peerId.toChatId());
          if(channelFull === null || channelFull === void 0 ? void 0 : channelFull.linked_chat_id) {
              replies = {
                  _: 'messageReplies',
                  pFlags: {
                      comments: true
                  },
                  channel_id: channelFull.linked_chat_id,
                  replies: 0,
                  replies_pts: 0
              };
          }
      }
      else if(this.appPeersManager.isMegagroup(peerId) && !replyTo) {
          replies = {
              _: 'messageReplies',
              pFlags: {},
              replies: 0,
              replies_pts: 0
          };
      }
      return replies;
  }

  generateFromId(peerId) {
      if(this.appPeersManager.isAnyChat(peerId) && (this.appPeersManager.isBroadcast(peerId) || this.isAnonymousSending(peerId))) {
          return undefined;
      }
      else {
          return this.appPeersManager.getOutputPeer(this.appUsersManager.getSelf().id.toPeerId());
      }
  }

  generateFlags(peerId) {
      const pFlags = {};
      const fromId = this.appUsersManager.getSelf().id;
      if(peerId !== fromId) {
          pFlags.out = true;
          if(!this.appPeersManager.isChannel(peerId) && !this.appUsersManager.isBot(peerId)) {
              pFlags.unread = true;
          }
      }
      if(this.appPeersManager.isBroadcast(peerId)) {
          pFlags.post = true;
      }
      return pFlags;
  }

  generateForwardHeader(toPeerId, originalMessage, isReply) {
      if(!originalMessage) {
          return;
      }
      const myId = this.appPeersManager.peerId;
      const fromId = originalMessage.fromId;
      const fromPeerId = originalMessage.peerId;
      const originalFwdFrom = originalMessage.fwd_from;
      if(fromId === myId &&
          fromPeerId === myId &&
          !originalFwdFrom &&
          !isReply) {
          return;
      }
      const fwdHeader = {
          _: 'messageFwdHeader',
          date: originalMessage.date,
          pFlags: {}
      };
      let privateForwardName;
      if(fromId.isUser()) {
          const userFull = this.appProfileManager.getCachedFullUser(fromId.toUserId());
          privateForwardName = userFull === null || userFull === void 0 ? void 0 : userFull.private_forward_name;
      }
      if(originalFwdFrom) {
          const copyKeys = [
              'from_id',
              'from_name',
              'channel_post',
              'post_author'
          ];
          copyKeys.forEach((key) => {
              // @ts-ignore
              fwdHeader[key] = originalFwdFrom[key];
          });
      }
      else {
          fwdHeader.post_author = originalMessage.post_author;
          if(!privateForwardName) {
              fwdHeader.from_id = this.appPeersManager.getOutputPeer(fromId);
          }
          if(this.appPeersManager.isBroadcast(fromPeerId)) {
              fwdHeader.channel_post = originalMessage.id;
          }
      }
      fwdHeader.from_name || (fwdHeader.from_name = privateForwardName);
      if(toPeerId === myId && !isReply) {
          if(privateForwardName) {
              if(fwdHeader.from_name) {
                  fwdHeader.saved_from_name = privateForwardName;
              }
          }
          else {
              fwdHeader.saved_from_msg_id = originalMessage.id;
              fwdHeader.saved_from_peer = this.appPeersManager.getOutputPeer(fromPeerId);
              if(originalFwdFrom) {
                  fwdHeader.saved_from_id = this.appPeersManager.getOutputPeer(fromId);
              }
          }
          if(originalMessage.pFlags.out && !this.appPeersManager.isBroadcast(fromPeerId)) {
              fwdHeader.pFlags.saved_out = true;
          }
          if(originalFwdFrom) {
              fwdHeader.saved_date = originalMessage.date;
          }
      }
      return fwdHeader;
  }

  getInputMediaWebPage(options) {
      if(!options.webPage) {
          return;
      }
      return {
          _: 'inputMediaWebPage',
          url: options.webPage.url,
          pFlags: {
              force_large_media: options.webPageOptions.largeMedia || undefined,
              force_small_media: options.webPageOptions.smallMedia || undefined,
              optional: options.webPageOptions.optional || undefined
          }
      };
  }

  generateOutgoingWebPage(message, options) {
      if(message._ !== 'message') {
          return {};
      }
      if(!options.webPage) {
          return {no_webpage: options.noWebPage};
      }
      message.media = {
          _: 'messageMediaWebPage',
          pFlags: {
              force_large_media: options.webPageOptions.largeMedia || undefined,
              force_small_media: options.webPageOptions.smallMedia || undefined
          },
          webpage: options.webPage
      };
      if(options.invertMedia) {
          message.pFlags.invert_media = true;
      }
      return {
          media: this.getInputMediaWebPage(options)
      };
  }

  generateFakeAvatarMessage(peerId, photo) {
      const maxId = Number.MAX_SAFE_INTEGER;
      const message = {
          _: 'messageService',
          pFlags: {},
          action: {
              _: 'messageActionChannelEditPhoto',
              photo
          },
          id: maxId,
          peer_id: this.appPeersManager.getOutputPeer(peerId),
          mid: maxId,
          peerId,
          date: photo.date,
          fromId: peerId
      };
      this.getHistoryMessagesStorage(peerId).set(maxId, message);
      return message;
  }

  generateOutgoingPaidMedia(messages, stars) {
      return {
          _: 'messageMediaPaidMedia',
          extended_media: messages.map(({media}) => ({_: 'messageExtendedMedia', media})),
          stars_amount: '' + stars
      };
  }

  isAnonymousSending(peerId) {
      var _a, _b;
      if(!peerId.isAnyChat()) {
          return false;
      }
      const chat = this.appPeersManager.getPeer(peerId);
      return (_b = (_a = chat.admin_rights) === null || _a === void 0 ? void 0 : _a.pFlags) === null || _b === void 0 ? void 0 : _b.anonymous;
  }

  cancelPendingMessage(randomId, preserveMedia = false) {
      var _a;
      const pendingData = this.pendingByRandomId[randomId];
      /* if(DEBUG) {
        this.log('cancelPendingMessage', randomId, pendingData);
      } */
      if(pendingData) {
          const {peerId, tempId, storage} = pendingData;
          this.cancelSlowModeMessage(peerId, randomId);
          const historyStorage = this.getHistoryStorage(peerId);
          const tempMessage = this.getMessageFromStorage(storage, tempId);
          if((tempMessage === null || tempMessage === void 0 ? void 0 : tempMessage._) === 'message' && ((_a = tempMessage === null || tempMessage === void 0 ? void 0 : tempMessage.media) === null || _a === void 0 ? void 0 : _a._) === 'messageMediaPoll') {
              const pollId = tempMessage.media.poll.id;
              this.appPollsManager.runUploadingCancelCallbacksForPoll(pollId);
          }
          if(this.appPeersManager.isChannel(peerId)) {
              this.apiUpdatesManager.processLocalUpdate({
                  _: 'updateDeleteChannelMessages',
                  channel_id: peerId.toChatId(),
                  messages: [tempId],
                  pts: undefined,
                  pts_count: undefined
              });
          }
          else {
              this.apiUpdatesManager.processLocalUpdate({
                  _: 'updateDeleteMessages',
                  messages: [tempId],
                  pts: undefined,
                  pts_count: undefined
              });
          }
          historyStorage.history.delete(tempId);
          this.rejectPendingMessageCallbacks(tempId, makeError('UPLOAD_CANCELED'));
          tempMessage && this.handleReleasingMessage(tempMessage, storage, preserveMedia);
          delete this.pendingByRandomId[randomId];
          this.deleteMessageFromStorage(storage, tempId);
          this.deletePendingTopMsg(peerId, tempId);
          if(this.offlineOutbox && this.offlineOutbox.findPendingSend(peerId, tempId)) {
              void this.offlineOutbox.cancelPendingSend(peerId, tempId);
          }
          return true;
      }
      return false;
  }

  deletePendingTopMsg(peerId, id) {
      if(this.pendingTopMsgs[peerId] === id) {
          delete this.pendingTopMsgs[peerId];
      }
  }

  generateEmptyMessage(mid) {
      return undefined;
      // return {
      //   _: 'messageEmpty',
      //   id: getServerMessageId(mid),
      //   mid,
      //   deleted: true,
      //   pFlags: {}
      // };
  }

  onMessagesSendError(messages, error, repayRequest) {
      messages.forEach((message) => {
          if(message.error === error) {
              return;
          }
          // * cancel uploading rest of files if it's a single-message album
          const {uploadingFileName} = message;
          if((uploadingFileName === null || uploadingFileName === void 0 ? void 0 : uploadingFileName.length) > 1) {
              uploadingFileName.forEach((name) => {
                  this.apiFileManager.cancelDownload(name);
              });
          }
          this.modifyMessage(message, (message) => {
              if(error) {
                  message.error = error;
                  message.repayRequest = repayRequest;
              }
              else {
                  delete message.error;
                  delete message.repayRequest;
              }
          }, undefined, true);
          if(error) {
              this.rootScope.dispatchEvent('message_error', {storageKey: message.storageKey, peerId: message.peerId, tempId: message.mid, error});
              const dialog = this.getDialogOnly(message.peerId);
              if(dialog) {
                  this.rootScope.dispatchEvent('dialog_unread', {peerId: message.peerId, dialog});
              }
          }
      });
  }

  generateTempMessageId(peerId, topMessage, canBeOld) {
      var _a;
      if(!topMessage) {
          const dialog = this.getDialogOnly(peerId);
          const historyStorage = this.historiesStorage[peerId];
          topMessage = ((_a = dialog === null || dialog === void 0 ? void 0 : dialog.top_message) !== null && _a !== void 0 ? _a : historyStorage === null || historyStorage === void 0 ? void 0 : historyStorage.maxId) || 0;
      }
      const tempMid = this.tempMids[peerId];
      if(tempMid && tempMid > topMessage && !canBeOld) {
          topMessage = tempMid;
      }
      const channelId = this.appPeersManager.isChannel(peerId) ? peerId.toChatId() : undefined;
      const newMid = this.appMessagesIdsManager.generateTempMessageId(topMessage, channelId);
      if(!tempMid || newMid > tempMid) {
          this.tempMids[peerId] = newMid;
      }
      return newMid;
  }

  checkPendingMessage(message) {
      const randomId = this.pendingByMessageId[message.mid] ||
          this.getBotforumTypingMessage(message);
      let pendingMessage;
      if(randomId) {
          const pendingData = this.pendingByRandomId[randomId];
          if(pendingMessage = this.finalizePendingMessage(randomId, message)) {
              this.rootScope.dispatchEvent('history_update', {
                  storageKey: pendingData.storage.key,
                  message,
                  tempId: pendingData.tempId,
                  sequential: pendingData.sequential
              });
          }
          delete this.pendingByMessageId[message.mid];
          this.deleteBotforumTypingMessageByRandomId(message.peerId, '' + randomId);
      }
      return pendingMessage;
  }

  finalizePendingMessage(randomId, finalMessage) {
      const pendingData = this.pendingByRandomId[randomId];
      if(!pendingData) {
          return;
      }
      const {peerId, tempId, threadId, storage} = pendingData;
      [
          this.getHistoryStorage(peerId),
          threadId ? this.getHistoryStorage(peerId, threadId) : undefined
      ]
          .filter(Boolean)
          .forEach((storage) => {
          storage.history.delete(tempId);
      });
      // this.log('pending', randomID, historyStorage.pending)
      const tempMessage = this.getMessageFromStorage(storage, tempId);
      if(tempMessage) {
          this.updateMessageContextForDeletion(tempMessage, true, finalMessage.mid);
          delete finalMessage.pFlags.is_outgoing;
          delete finalMessage.pending;
          delete finalMessage.error;
          delete finalMessage.random_id;
          delete finalMessage.send;
          if(finalMessage._ === 'message') {
              delete finalMessage.pFlags.currentlyTyping;
          }
      }
      this.rootScope.dispatchEvent('messages_pending');
      delete this.pendingByRandomId[randomId];
      this.deletePendingTopMsg(peerId, tempId);
      this.finalizePendingMessageCallbacks(storage, tempId, finalMessage);
      return tempMessage;
  }

  finalizePendingMessageCallbacks(storage, tempId, message) {
      var _a, _b, _c, _d, _e, _f, _g;
      const callbacks = this.takeTempFinalizeCallbacks(tempId);
      // this.log.warn(callbacks, tempId);
      if(callbacks !== undefined) {
          for(const name in callbacks) {
              const {deferred, callback} = callbacks[name];
              // this.log(`finalizePendingMessageCallbacks: will invoke ${name} callback`);
              Promise.resolve()
                  .then(() => callback(message))
                  .then(deferred.resolve.bind(deferred), deferred.reject.bind(deferred));
          }
      }
      const tempMessage = this.getMessageFromStorage(storage, tempId);
      // set cached url to media
      if(message.media) {
          assumeType(message);
          const {photo: newPhoto, document: newDoc} = message.media;
          const newExtendedMedia = message.media.extended_media;
          if(newPhoto) {
              this.updatePhoto(newPhoto, '' + tempId);
          }
          else if(newDoc) {
              this.updateDocument(newDoc, '' + tempId);
          }
          else if(newExtendedMedia) {
              const mediaTempId = this.mediaTempMap[tempId];
              newExtendedMedia.forEach((extendedMedia, idx) => {
                  const {photo} = extendedMedia.media;
                  const {document} = extendedMedia.media;
                  const id = '' + (mediaTempId + idx);
                  if(photo)
                      this.updatePhoto(photo, id);
                  else if(document)
                      this.updateDocument(document, id);
              });
          }
          else if(message.media._ === 'messageMediaPoll' && tempMessage._ === 'message' && tempMessage.media._ === 'messageMediaPoll') {
              const updateMedia = (prevMedia, newMedia) => {
                  var _a, _b;
                  if((prevMedia === null || prevMedia === void 0 ? void 0 : prevMedia._) === 'messageMediaPhoto' && (newMedia === null || newMedia === void 0 ? void 0 : newMedia._) === 'messageMediaPhoto' && ((_a = newMedia.photo) === null || _a === void 0 ? void 0 : _a._) === 'photo') {
                      this.updatePhoto(newMedia.photo, '' + prevMedia.photo.id);
                  }
                  if((prevMedia === null || prevMedia === void 0 ? void 0 : prevMedia._) === 'messageMediaDocument' && (newMedia === null || newMedia === void 0 ? void 0 : newMedia._) === 'messageMediaDocument' && ((_b = newMedia.document) === null || _b === void 0 ? void 0 : _b._) === 'document') {
                      this.updateDocument(newMedia.document, '' + prevMedia.document.id);
                  }
              };
              const prevPollId = tempMessage.media.poll.id;
              delete this.appPollsManager.polls[prevPollId];
              delete this.appPollsManager.results[prevPollId];
              updateMedia(tempMessage.media.attached_media, message.media.attached_media);
              updateMedia((_a = tempMessage.media.results) === null || _a === void 0 ? void 0 : _a.solution_media, (_b = message.media.results) === null || _b === void 0 ? void 0 : _b.solution_media);
              const prevAnswers = (_c = tempMessage.media.poll.answers) !== null && _c !== void 0 ? _c : [];
              const newAnswers = (_d = message.media.poll.answers) !== null && _d !== void 0 ? _d : [];
              for(let i = 0; i < prevAnswers.length; i++) {
                  if(((_e = prevAnswers[i]) === null || _e === void 0 ? void 0 : _e._) !== 'pollAnswer' || ((_f = newAnswers[i]) === null || _f === void 0 ? void 0 : _f._) !== 'pollAnswer')
                      continue;
                  updateMedia(prevAnswers[i].media, (_g = newAnswers[i]) === null || _g === void 0 ? void 0 : _g.media);
              }
          }
      }
      this.deleteMessageFromStorage(storage, tempId);
      if(!tempMessage.reply_markup && message.reply_markup) {
          setTimeout(() => {
              if(!this.getMessageFromStorage(storage, message.mid)) {
                  return;
              }
              this.rootScope.dispatchEvent('message_edit', {storageKey: storage.key, peerId: message.peerId, mid: message.mid, message});
          }, 0);
      }
      this.handleReleasingMessage(tempMessage, storage);
      this.onMessageModification(message, storage); // * mirror it
      this.rootScope.dispatchEvent('message_sent', {storageKey: storage.key, tempId, tempMessage, mid: message.mid, message});
  }
}
