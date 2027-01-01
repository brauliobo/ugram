import tsNow from '@helpers/tsNow';
import {SliceEnd} from '@helpers/slicedArray';
import {NULL_PEER_ID, SERVICE_PEER_ID} from '@appManagers/constants';
import copy from '@helpers/object/copy';
import deepEqual from '@helpers/object/deepEqual';
import getServerMessageId from '@appManagers/utils/messageId/getServerMessageId';
import ctx from '@environment/ctx';
import noop from '@helpers/noop';
import pause from '@helpers/schedulers/pause';
import setBooleanFlag from '@helpers/object/setBooleanFlag';
import getMessageThreadId from '@appManagers/utils/messages/getMessageThreadId';
import {isForumTopic, isSavedDialog, isDialog} from '@appManagers/utils/dialogs/isDialog';
import getDialogKey from '@appManagers/utils/dialogs/getDialogKey';
import isMentionUnread from '@appManagers/utils/messages/isMentionUnread';
import {createBotforumTopicFromAction} from '@appManagers/utils/dialogs/createBotforumTopicFromAction';
import {HistoryType} from '@appManagers/messages/shared';

export class MessagesUpdatesMixin {
  handleNewDialogs() {
      let newMaxSeenId = 0;
      const updateMap = new Map();
      const processDialog = (dialog) => {
          var _a, _b;
          const {peerId} = dialog;
          this.dialogsStorage.pushDialog({dialog});
          if(!this.appPeersManager.isChannel(peerId)) {
              newMaxSeenId = Math.max(newMaxSeenId, dialog.top_message || 0);
          }
          let cache = updateMap.get(peerId);
          if(!cache) {
              updateMap.set(peerId, cache = {});
          }
          if(isForumTopic(dialog)) {
              ((_a = cache.topics) !== null && _a !== void 0 ? _a : (cache.topics = new Map())).set(dialog.id, dialog);
          }
          else if(isSavedDialog(dialog)) {
              ((_b = cache.saved) !== null && _b !== void 0 ? _b : (cache.saved = new Map())).set(dialog.savedPeerId, dialog);
          }
          else {
              cache.dialog = dialog;
          }
      };
      for(const [peerId, obj] of this.newDialogsToHandle) {
          const isDialogDefined = 'dialog' in obj;
          const {dialog, topics, saved} = obj;
          if(isDialogDefined) {
              if(!dialog) {
                  this.reloadConversation(peerId.toPeerId());
              }
              else if(this.dialogsStorage.getDialogOnly(peerId)) { // * can be already dropped
                  processDialog(dialog);
              }
          }
          topics === null || topics === void 0 ? void 0 : topics.forEach((topic, id) => {
              if(!topic) {
                  this.dialogsStorage.getForumTopicById(peerId, id);
              }
              else if(this.dialogsStorage.getForumTopic(peerId, id)) { // * can be already dropped
                  processDialog(topic);
              }
          });
          saved === null || saved === void 0 ? void 0 : saved.forEach((savedDialog, savedPeerId) => {
              if(!savedDialog) {
                  this.dialogsStorage.getSavedDialogById(savedPeerId);
              }
              else if(this.dialogsStorage.getAnyDialog(peerId, savedPeerId)) { // * can be already dropped
                  processDialog(savedDialog);
              }
          });
      }
      // this.log('after order:', this.dialogsStorage[0].map((d) => d.peerId));
      if(newMaxSeenId !== 0) {
          this.incrementMaxSeenId(newMaxSeenId);
      }
      this.dialogsStorage.flushMirroredDialogs?.();
      this.rootScope.dispatchEvent('dialogs_multiupdate', updateMap);
      this.newDialogsToHandle.clear();
  }

  handleNotifications() {
      ctx.clearTimeout(this.notificationsHandlePromise);
      this.notificationsHandlePromise = undefined;
      // var timeout = $rootScope.idle.isIDLE && StatusManager.isOtherDeviceActive() ? 30000 : 1000;
      // const timeout = 1000;
      for(const key in this.notificationsToHandle) {
          const [peerId, threadId] = key.split('_');
          // if(rootScope.peerId === peerId && !rootScope.idle.isIDLE) {
          // continue;
          // }
          const notifyPeerToHandle = this.notificationsToHandle[key];
          this.getNotifyPeerSettings(peerId.toPeerId(), threadId ? +threadId : undefined)
              .then(({muted, peerTypeNotifySettings}) => {
              const topMessage = notifyPeerToHandle.topMessage;
              if((muted && !topMessage.pFlags.mentioned) || !topMessage.pFlags.unread) {
                  return;
              }
              // setTimeout(() => {
              if(topMessage.pFlags.unread) {
                  this.notifyAboutMessage(topMessage, {
                      fwdCount: notifyPeerToHandle.fwdCount,
                      peerTypeNotifySettings
                  });
              }
              // }, timeout);
          }).catch(noop);
      }
      this.notificationsToHandle = {};
  }

  onUpdateMessageId(update) {
      const randomId = update.random_id;
      const pendingData = this.pendingByRandomId[randomId];
      if(!pendingData) {
          return;
      }
      const {peerId} = pendingData;
      const channelId = this.appPeersManager.isChannel(peerId) ? peerId.toChatId() : undefined;
      const mid = this.appMessagesIdsManager.generateMessageId(update.id, channelId);
      this.pendingByMessageId[mid] = randomId;
      // const {storage} = pendingData;
      // const message = this.getMessageFromStorage(storage, mid);
      // if(message) { // if message somehow already exists
      //   this.checkPendingMessage(message);
      // }
  }

  onUpdateNewMessage(update) {
      var _a, _b, _c, _d, _e;
      var _f;
      const message = update.message;
      const peerId = this.getMessagePeer(message);
      const storage = this.getHistoryMessagesStorage(peerId);
      // * local update
      const isLocalThreadUpdate = update._ === 'updateNewDiscussionMessage';
      // * temporary save the message for info (peerId, reply mids...)
      this.saveMessages([message], {storage: this.createMessageStorage(peerId, 'temp')});
      // * check if sent message is already in storage
      // const oldMessage = this.getMessageFromStorage(storage, message.mid);
      // if(
      //   (message as Message.message).pFlags.is_outgoing &&
      //   oldMessage &&
      //   !(oldMessage as Message.message).pFlags.is_outgoing
      // ) {
      //   this.checkPendingMessage(message);
      //   return;
      // }
      const isForum = this.appPeersManager.isForum(peerId);
      const threadKey = this.getThreadKey(message);
      let threadId = threadKey ? +threadKey.split('_')[1] : undefined;
      // A `messageActionTopicCreate` service message only ever exists inside a forum, so its arrival is
      // itself proof the channel is a forum — even when our cached channel flag is still stale (e.g. the
      // group was JUST converted into a forum on another account and `pFlags.forum=true` hasn't reached
      // us yet). Trusting the stale flag here would leave `threadId` undefined (getMessageThreadId only
      // derives it for a topic-create when `isForum` is already true), the whole topic-create branch
      // below would be skipped, and the brand-new topic would be dropped until a full app reload.
      const topicCreateAction = message._ === 'messageService' &&
          ((_a = message.action) === null || _a === void 0 ? void 0 : _a._) === 'messageActionTopicCreate' ?
          message.action :
          undefined;
      if(topicCreateAction && !threadId) {
          threadId = message.mid;
      }
      const dialog = this.dialogsStorage.getAnyDialog(peerId, isLocalThreadUpdate ? threadId : undefined);
      if((!dialog || this.reloadConversationsPeers.has(peerId)) && !isLocalThreadUpdate) {
          let good = true;
          if(peerId.isAnyChat()) {
              good = this.appChatsManager.isInChat(peerId.toChatId());
          }
          if(good) {
              this.handleNewUpdateAfterReload(peerId, update);
              return;
          }
          // return;
      }
      if(threadId && !isLocalThreadUpdate) {
          const threadStorage = (_b = this.threadsStorage[peerId]) === null || _b === void 0 ? void 0 : _b[threadId];
          const update = {
              _: 'updateNewDiscussionMessage',
              message
          };
          if((this.appChatsManager.isForum(peerId.toChatId()) || this.appPeersManager.isBotforum(peerId) || topicCreateAction) && !this.dialogsStorage.getForumTopic(peerId, threadId)) {
              if(topicCreateAction) {
                  // The topic-create service message already carries the whole topic (title, icon, id), so
                  // build it locally instead of fetching it by id. `messages.getForumTopicsByID` races
                  // server-side replication right after creation — it can briefly report the brand-new topic
                  // as deleted/absent, which would blacklist it in `deletedTopics` permanently and hide it
                  // until a full reload (reopening the forum / new messages in the topic wouldn't recover it).
                  this.dialogsStorage.applyLocalForumTopics(peerId, [
                      createBotforumTopicFromAction({message: message, action: topicCreateAction})
                  ]);
              }
              else {
                  // this.dialogsStorage.getForumTopicById(peerId, threadId);
                  this.handleNewUpdateAfterReload(peerId, update, threadId);
              }
          }
          else if(peerId === this.appPeersManager.peerId && !this.dialogsStorage.getAnyDialog(peerId, threadId)) {
              this.handleNewUpdateAfterReload(peerId, update, threadId);
          }
          else if(
              threadStorage ||
              ((this.appChatsManager.isForum(peerId.toChatId()) || this.appPeersManager.isBotforum(peerId)) &&
                  this.dialogsStorage.getForumTopic(peerId, threadId))
          ) {
              this.onUpdateNewMessage(update);
          }
      }
      if(message._ === 'messageService') {
          const {action} = message;
          if(!isLocalThreadUpdate && action._ === 'messageActionSetChatTheme') {
              this.appProfileManager.updateChatAppearance(peerId, {theme: action.theme});
          }
          if(!isLocalThreadUpdate && action._ === 'messageActionSetChatWallPaper' &&
              (message.pFlags.out || action.pFlags.for_both || !peerId.isUser())) {
              this.appProfileManager.updateChatAppearance(peerId, {wallpaper: action.wallpaper});
          }
          if(action._ === 'messageActionPaymentSent' && message.reply_to) {
              const replyTo = message.reply_to;
              this.rootScope.dispatchEvent('payment_sent', {
                  peerId: replyTo.reply_to_peer_id ?
                      this.appPeersManager.getPeerId(replyTo.reply_to_peer_id) :
                      message.peerId,
                  mid: message.reply_to_mid,
                  receiptMessage: message
              });
          }
          if(action._ === 'messageActionTopicEdit' && !isLocalThreadUpdate) {
              const topic = this.dialogsStorage.getForumTopic(peerId, threadId);
              if(!topic) {
                  this.dialogsStorage.getForumTopicById(peerId, threadId);
              }
              else {
                  const oldTopic = copy(topic);
                  if(action.title !== undefined) {
                      topic.title = action.title;
                  }
                  if(action.closed !== undefined) {
                      setBooleanFlag(topic.pFlags, 'closed', action.closed);
                  }
                  if(action.hidden !== undefined) {
                      setBooleanFlag(topic.pFlags, 'hidden', action.hidden);
                  }
                  if(action.icon_emoji_id !== undefined) {
                      topic.icon_emoji_id = action.icon_emoji_id;
                  }
                  this.scheduleHandleNewDialogs(peerId, topic);
                  this.dialogsStorage.processTopicUpdate(topic, oldTopic);
              }
          }
          if(action._ === 'messageActionPaidMessagesPrice' && this.appPeersManager.isBroadcast(message === null || message === void 0 ? void 0 : message.peerId)) {
              const chat = this.appChatsManager.getChat(message.peerId.toChatId());
              const linkedChatId = (chat === null || chat === void 0 ? void 0 : chat._) === 'channel' && !((_c = chat === null || chat === void 0 ? void 0 : chat.pFlags) === null || _c === void 0 ? void 0 : _c.monoforum) && (chat === null || chat === void 0 ? void 0 : chat.linked_monoforum_id);
              if(linkedChatId)
                  this.reloadConversation(linkedChatId.toPeerId(true));
          }
      }
      /* if(update._ === 'updateNewChannelMessage') {
        const chat = appChatsManager.getChat(peerId.toChatId());
        if(chat.pFlags && (chat.pFlags.left || chat.pFlags.kicked)) {
          return;
        }
      } */
      this.saveMessages([message], {storage});
      this.persistMessagesToLocalCache?.([message], peerId);
      // this.log.warn(dT(), 'message unread', message.mid, message.pFlags.unread)
      /* if((message as Message.message).grouped_id) {
        this.log('updateNewMessage', message);
      } */
      this.checkPendingMessage(message);
      const historyStorage = this.getHistoryStorage(peerId, isLocalThreadUpdate ? threadId : undefined);
      if(!isLocalThreadUpdate) {
          this.updateMessageRepliesIfNeeded(message, true);
      }
      // * so message can exist if reloadConversation came back earlier with mid
      const ignoreExisting = update.ignoreExisting;
      const isExisting = !!historyStorage.history.findSlice(message.mid);
      this.updateMessageContextForInserting(message);
      if(isExisting) {
          if(!ignoreExisting) {
              return false;
          }
      }
      else {
          // * catch situation with disconnect. if message's id is lower than we already have (in bottom end slice), will sort it
          const firstSlice = historyStorage.history.first;
          let inserted = false;
          if(firstSlice.isEnd(SliceEnd.Bottom)) {
              let i = 0;
              for(const length = firstSlice.length; i < length; ++i) {
                  if(message.mid > firstSlice[i]) {
                      break;
                  }
              }
              if(i > 0) {
                  firstSlice.splice(i, 0, message.mid);
                  inserted = true;
              }
          }
          if(!inserted) {
              historyStorage.history.unshift(message.mid);
          }
          if(historyStorage.count !== null) {
              ++historyStorage.count;
          }
      }
      if(!historyStorage.maxId || message.mid > historyStorage.maxId) {
          historyStorage._maxId = message.mid;
      }
      if(this.mergeReplyKeyboard(historyStorage, message)) {
          this.rootScope.dispatchEvent('history_reply_markup', {peerId});
      }
      const fromId = message.fromId;
      if(fromId.isUser() && !message.pFlags.out && message.from_id) {
          if(!message.pFlags.offline) {
              this.appUsersManager.forceUserOnline(fromId, message.date);
          }
          const action = {
              _: 'sendMessageCancelAction'
          };
          let update;
          if(peerId.isUser()) {
              update = {
                  _: 'updateUserTyping',
                  action,
                  user_id: fromId
              };
          }
          else if(this.appPeersManager.isChannel(peerId)) {
              update = {
                  _: 'updateChannelUserTyping',
                  action,
                  channel_id: peerId.toChatId(),
                  from_id: this.appPeersManager.getOutputPeer(fromId),
                  top_msg_id: threadId ? getServerMessageId(threadId) : undefined
              };
          }
          else {
              update = {
                  _: 'updateChatUserTyping',
                  action,
                  chat_id: peerId.toChatId(),
                  from_id: this.appPeersManager.getOutputPeer(fromId)
              };
          }
          this.apiUpdatesManager.processLocalUpdate(update);
      }
      if(!isLocalThreadUpdate) {
          this.updateSlowModeOnNewMessage(message);
          this.updateNoForwardsOnNewMessage(message);
      }
      // commented to render the message if it's been sent faster than history_append came to main thread
      // if(!pendingMessage) {
      if(!isLocalThreadUpdate) {
          this.handleNewMessage(message);
      }
      // }
      const isTopic = isForumTopic(dialog);
      const isSaved = isSavedDialog(dialog);
      if((isLocalThreadUpdate && !isTopic && !isSaved) || !dialog) {
          return;
      }
      if(isTopic) {
          this.setMessageUnreadByDialog(message, dialog);
      }
      const inboxUnread = !message.pFlags.out && message.pFlags.unread;
      {
          // Guard against double-counting: never increment for a message whose mid
          // is already covered by `read_inbox_max_id` (e.g. a stale replay from
          // the after-reload queue, or a duplicated update bypassing pts dedup).
          const readInboxMaxId = dialog.read_inbox_max_id;
          const isPastReadCursor = readInboxMaxId !== undefined && message.mid <= readInboxMaxId;
          if(inboxUnread && message.mid > dialog.top_message && !isSaved && !isPastReadCursor) {
              const releaseUnreadCount = this.dialogsStorage.prepareDialogUnreadCountModifying(dialog);
              ++dialog.unread_count;
              if(isMentionUnread(message)) {
                  ++dialog.unread_mentions_count;
                  this.modifyCachedMentions({peerId, mid: message.mid, add: true, threadId: isTopic ? threadId : undefined});
              }
              releaseUnreadCount();
          }
          if(message.mid >= dialog.top_message) {
              this.setDialogTopMessage(message, dialog);
          }
      }
      if(((!isLocalThreadUpdate && !isForum) || isTopic) && inboxUnread) {
          const notifyPeer = threadKey || peerId;
          const notifyPeerToHandle = (_d = (_f = this.notificationsToHandle)[notifyPeer]) !== null && _d !== void 0 ? _d : (_f[notifyPeer] = {
              fwdCount: 0,
              fromId: NULL_PEER_ID
          });
          if(notifyPeerToHandle.fromId !== fromId) {
              notifyPeerToHandle.fromId = fromId;
              notifyPeerToHandle.fwdCount = 0;
          }
          if(message.fwd_from) {
              ++notifyPeerToHandle.fwdCount;
          }
          notifyPeerToHandle.topMessage = message;
          (_e = this.notificationsHandlePromise) !== null && _e !== void 0 ? _e : (this.notificationsHandlePromise = ctx.setTimeout(this.handleNotifications, 0));
      }
      const isMonoforumMessage = message.peerId !== this.rootScope.myId && message.saved_peer_id;
      if(isMonoforumMessage) {
          this.monoforumDialogsStorage.checkLastMessageForExistingDialog(message);
      }
  }

  onUpdateEditMessage(update) {
      var _a, _b, _c, _d, _e;
      var _f, _g;
      const message = update.message;
      const peerId = this.getMessagePeer(message);
      const channelId = this.appPeersManager.isChannel(peerId) ? peerId.toChatId() : undefined;
      const mid = this.appMessagesIdsManager.generateMessageId(message.id, channelId);
      const storage = this.getHistoryMessagesStorage(peerId);
      if(!storage.has(mid)) {
          this.fixDialogUnreadMentionsIfNoMessage({peerId, threadId: getMessageThreadId(message, {isForum: this.appPeersManager.isForum(peerId), isBotforum: this.appPeersManager.isBotforum(peerId)}), force: true});
          // this.fixDialogUnreadMentionsIfNoMessage(peerId);
          return;
      }
      // console.trace(dT(), 'edit message', message)
      const oldMessage = this.getMessageFromStorage(storage, mid);
      this.appUgramManager.recordMessageEdit(peerId, mid, oldMessage, message).catch(noop);
      const newMessage = this.modifyMessage(oldMessage, () => {
          this.saveMessages([message], {storage});
          const newMessage = this.getMessageFromStorage(storage, mid);
          // if(newMessage?._ === 'message' && oldMessage?._ === 'message' && oldMessage.uploadingFileName) {
          //   newMessage.uploadingFileName = [...oldMessage.uploadingFileName];
          // }
          return newMessage;
      }, false, true);
      const pendingEdit = this.pendingEditingMessages.get(mid);
      if(pendingEdit && !pendingEdit.canceled) {
          const {mediaTempId} = pendingEdit;
          if(message._ === 'message') {
              if(((_a = message.media) === null || _a === void 0 ? void 0 : _a._) === 'messageMediaPhoto' && ((_b = message.media.photo) === null || _b === void 0 ? void 0 : _b._) === 'photo') {
                  this.updatePhoto(message.media.photo, '' + mediaTempId);
              }
              else if(((_c = message.media) === null || _c === void 0 ? void 0 : _c._) === 'messageMediaDocument' && ((_d = message.media.document) === null || _d === void 0 ? void 0 : _d._) === 'document') {
                  this.updateDocument(message.media.document, mediaTempId);
              }
          }
      }
      this.handleEditedMessage(oldMessage, newMessage, storage);
      this.persistMessagesToLocalCache?.([newMessage], peerId);
      const dialog = this.getDialogOnly(peerId);
      // if sender erased mention
      /* if(dialog.unread_mentions_count && (oldMessage as Message.message)?.pFlags?.mentioned && !message.pFlags.mentioned) {
        --dialog.unread_mentions_count;
        this.modifyCachedMentions(peerId, mid, false);
      } */
      const isTopMessage = (dialog === null || dialog === void 0 ? void 0 : dialog.top_message) === mid;
      if(message.clear_history) {
          if(isTopMessage) {
              this.rootScope.dispatchEvent('dialog_flush', {peerId, dialog});
          }
          return;
      }
      let dispatchEditEvent = true;
      // Avoid a redundant full bubble re-render when ONLY reactions changed; still
      // dispatch `message_edit` when text, media, views, or replies also changed.
      if(oldMessage && !deepEqual(oldMessage.reactions, newMessage.reactions)) {
          const newReactions = newMessage.reactions;
          newMessage.reactions = oldMessage.reactions;
          this.apiUpdatesManager.processLocalUpdate({
              _: 'updateMessageReactions',
              peer: this.appPeersManager.getOutputPeer(peerId),
              msg_id: message.id,
              reactions: newReactions
          });
          const onlyReactionsChanged = oldMessage.message === newMessage.message &&
              oldMessage.views === newMessage.views &&
              oldMessage.forwards === newMessage.forwards &&
              deepEqual(oldMessage.factcheck, newMessage.factcheck) &&
              deepEqual(oldMessage.replies, newMessage.replies) &&
              deepEqual(oldMessage.media, newMessage.media) &&
              deepEqual(oldMessage.entities, newMessage.entities);
          if(onlyReactionsChanged) {
              dispatchEditEvent = false;
          }
      }
      if(dispatchEditEvent) {
          this.flushMirroredMessages?.();
          this.rootScope.dispatchEvent('message_edit', {
              storageKey: storage.key,
              peerId,
              mid,
              message
          });
      }
      if(isTopMessage) {
          this.dialogsStorage.setDialogToState(dialog);
      }
      const map = new Map();
      const getUpdateCache = () => {
          let cache = map.get(peerId);
          if(!cache) {
              map.set(peerId, cache = {});
          }
          return cache;
      };
      if((isTopMessage || message.grouped_id) && dialog) {
          getUpdateCache().dialog = dialog;
      }
      const threadKey = this.getThreadKey(message);
      if(threadKey) {
          const threadOrSavedId = +threadKey.split('_')[1];
          const dialog = this.dialogsStorage.getAnyDialog(peerId, threadOrSavedId);
          if(dialog) {
              ((_e = (_f = getUpdateCache())[_g = isSavedDialog(dialog) ? 'saved' : 'topics']) !== null && _e !== void 0 ? _e : (_f[_g] = new Map())).set(threadOrSavedId, dialog);
          }
      }
      if(map.size) {
          this.rootScope.dispatchEvent('dialogs_multiupdate', map);
      }
      if(message.saved_peer_id && peerId !== this.rootScope.myId) {
          const monoforumThreadId = this.getMonoforumThreadId(peerId, message.saved_peer_id);
          const monoforumDialog = this.monoforumDialogsStorage.getDialogByParent(peerId, monoforumThreadId);
          if((monoforumDialog === null || monoforumDialog === void 0 ? void 0 : monoforumDialog.top_message) === mid)
              this.rootScope.dispatchEvent('monoforum_dialogs_update', {dialogs: [monoforumDialog]});
      }
  }

  onUpdateServiceNotification(update) {
      var _a;
      // this.log('updateServiceNotification', update);
      if((_a = update.pFlags) === null || _a === void 0 ? void 0 : _a.popup) {
          this.rootScope.dispatchEvent('service_notification', update);
          return;
      }
      const fromId = SERVICE_PEER_ID;
      const peerId = fromId;
      const mid = this.generateTempMessageId(peerId);
      const message = {
          _: 'message',
          id: mid,
          from_id: this.appPeersManager.getOutputPeer(fromId),
          peer_id: this.appPeersManager.getOutputPeer(peerId),
          pFlags: {unread: true},
          date: (update.inbox_date || tsNow(true)) + this.timeManager.getServerTimeOffset(),
          message: update.message,
          media: update.media,
          entities: update.entities
      };
      if(!this.appUsersManager.hasUser(fromId)) {
          this.appUsersManager.saveApiUsers([{
                  _: 'user',
                  id: fromId,
                  pFlags: {verified: true},
                  access_hash: '0',
                  first_name: 'Telegram',
                  phone: '42777'
              }]);
      }
      this.saveMessages([message], {isOutgoing: true});
      if(update.inbox_date) {
          this.pendingTopMsgs[peerId] = mid;
          this.onUpdateNewMessage({
              _: 'updateNewMessage',
              message,
              pts: undefined,
              pts_count: undefined
          });
      }
  }

  handleNewMessage(message) {
      this.flushMirroredMessages?.();
      this.rootScope.dispatchEvent('history_multiappend', message);
  }

  scheduleHandleNewDialogs(peerId, dialog) {
      var _a, _b, _c;
      if(peerId !== undefined) {
          let obj = this.newDialogsToHandle.get(peerId);
          if(!obj) {
              this.newDialogsToHandle.set(peerId, obj = {});
          }
          const isObject = typeof (dialog) === 'object';
          if(!dialog || (isObject && isDialog(dialog))) {
              obj.dialog = dialog;
          }
          else {
              const threadOrSavedId = isObject ? getDialogKey(dialog) : dialog;
              const map = this.getHistoryType(peerId, {threadId: threadOrSavedId}) === HistoryType.Saved ? (_a = obj.saved) !== null && _a !== void 0 ? _a : (obj.saved = new Map()) : (_b = obj.topics) !== null && _b !== void 0 ? _b : (obj.topics = new Map());
              if(isObject) {
                  map.set(threadOrSavedId, dialog);
              }
              else {
                  map.set(threadOrSavedId, undefined);
              }
          }
      }
      return (_c = this.newDialogsHandlePromise) !== null && _c !== void 0 ? _c : (this.newDialogsHandlePromise = pause(0).then(() => {
          this.newDialogsHandlePromise = undefined;
          this.handleNewDialogs();
      }));
  }

  getUpdateAfterReloadKey(peerId, threadOrSavedId) {
      return peerId + (threadOrSavedId ? '_' + threadOrSavedId : '');
  }

  handleNewUpdateAfterReload(peerId, update, threadOrSavedId) {
      var _a;
      var _b, _c;
      const set = (_a = (_b = this.newUpdatesAfterReloadToHandle)[_c = this.getUpdateAfterReloadKey(peerId, threadOrSavedId)]) !== null && _a !== void 0 ? _a : (_b[_c] = new Set());
      if(set.has(update)) {
          this.log.error('here we go again', peerId);
          return;
      }
      update.ignoreExisting = true;
      set.add(update);
      this.scheduleHandleNewDialogs(peerId, threadOrSavedId);
  }
}
