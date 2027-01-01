import tsNow from '@helpers/tsNow';
import SlicedArray, {SliceEnd} from '@helpers/slicedArray';
import assumeType from '@helpers/assumeType';
import forEachReverse from '@helpers/array/forEachReverse';
import getServerMessageId from '@appManagers/utils/messageId/getServerMessageId';
import isEphemeralMessageId from '@appManagers/utils/messageId/isEphemeralMessageId';
import ctx from '@environment/ctx';
import noop from '@helpers/noop';
import MTProtoMessagePort from '@lib/mainWorker/mainMessagePort';
import makeError from '@helpers/makeError';
import reactionsEqual from '@appManagers/utils/reactions/reactionsEqual';
import getMessageThreadId from '@appManagers/utils/messages/getMessageThreadId';
import isLegacyMessageId from '@appManagers/utils/messageId/isLegacyMessageId';
import {isForumTopic} from '@appManagers/utils/dialogs/isDialog';
import getUnreadReactions from '@appManagers/utils/messages/getUnreadReactions';
import isMentionUnread from '@appManagers/utils/messages/isMentionUnread';
import {DO_NOT_READ_HISTORY, processLocalPtsUpdate} from '@appManagers/messages/shared';

export class MessagesReadAndMentionsMixin {
  isMergedReadCursorThread(peerId, threadId) {
      if(!threadId) {
          return false;
      }
      return !this.appChatsManager.isForum(peerId.toChatId()) &&
          !this.appPeersManager.isBotforum(peerId) &&
          !this.appPeersManager.isMonoforum(peerId);
  }

  getInboxReadMaxId(peerId, threadId) {
      var _a;
      const historyStorage = this.getHistoryStorage(peerId, threadId);
      if(this.isMergedReadCursorThread(peerId, threadId)) {
          const chatHistoryStorage = this.getHistoryStorage(peerId);
          return Math.max((_a = chatHistoryStorage.readMaxId) !== null && _a !== void 0 ? _a : 0, historyStorage.readMaxId);
      }
      // return peerId.isUser() ? Math.max(historyStorage.readMaxId, historyStorage.readOutboxMaxId) : historyStorage.readMaxId;
      return historyStorage.readMaxId;
  }

  getReadState({peerId, threadId}) {
      const historyStorage = this.getHistoryStorage(peerId, threadId);
      const readMaxId = this.getInboxReadMaxId(peerId, threadId);
      const message = this.getMessageByPeer(peerId, historyStorage.maxId); // usually message is missing, so pFlags.out won't be there anyway
      // readMaxId can be 4294967295 (0) — a chat where nothing has been read yet has no cursor to point at
      const hasCursor = this.isMergedReadCursorThread(peerId, threadId) || !!getServerMessageId(readMaxId);
      const hasUnread = !message?.pFlags.out && readMaxId < historyStorage.maxId && hasCursor;
      return {maxMessageId: readMaxId, unreadCursor: hasUnread ? readMaxId : 0};
  }

  getReadMaxIdIfUnread(peerId, threadId) {
      return this.getReadState({peerId, threadId}).unreadCursor;
  }

  readHistory({peerId, maxId = 0, threadId, monoforumThreadId, force = false}) {
      if(DO_NOT_READ_HISTORY) {
          return Promise.resolve();
      }
      if(maxId && (this.isEphemeralMessageId(maxId) ||
          this.isEphemeralMessage(this.getMessageByPeer(peerId, maxId)))) {
          const dialog = this.dialogsStorage.getAnyDialog(peerId, threadId || monoforumThreadId);
          maxId = (dialog === null || dialog === void 0 ? void 0 : dialog.top_message) || this.getHistoryStorage(peerId, threadId || monoforumThreadId).maxId || 0;
      }
      // console.trace('start read')
      this.log('readHistory:', peerId, maxId, threadId);
      // A maxId from a foreign mid namespace (channel-offset mid for a legacy peer or vice versa)
      // can only be a value leaked from another chat — e.g. raced in from the UI during a fast peer
      // switch. It must not get through: `getServerMessageId(maxId)` would ask the server to read up
      // to an arbitrary point, and storing it in `triedToReadMaxId` (monotonic) would permanently
      // latch `skipServerCall`, silently disabling server reads for this peer until the worker dies.
      if(maxId && isLegacyMessageId(maxId) === this.appPeersManager.isChannel(peerId)) {
          this.log.error('readHistory: refusing maxId from a foreign mid namespace', peerId, maxId, threadId, monoforumThreadId);
          return Promise.resolve();
      }
      const readMaxId = this.getReadMaxIdIfUnread(peerId, threadId || monoforumThreadId);
      if(!readMaxId) {
          if(threadId && !force) {
              const forumTopic = this.dialogsStorage.getForumTopic(peerId, threadId);
              if(forumTopic && !getServerMessageId(forumTopic.read_inbox_max_id)) {
                  force = true;
              }
          }
          if(!force) {
              const isAnyForum = this.appChatsManager.isForum(peerId.toChatId()) || this.appPeersManager.isBotforum(peerId);
              const dialog = isAnyForum && threadId ?
                  this.dialogsStorage.getForumTopic(peerId, threadId) :
                  this.appPeersManager.isMonoforum(peerId) && monoforumThreadId ?
                      this.monoforumDialogsStorage.getDialogByParent(peerId, monoforumThreadId) :
                      this.getDialogOnly(peerId);
              if(dialog && this.isDialogUnread(dialog)) {
                  force = true;
              }
          }
          if(!force) {
              this.log('readHistory: isn\'t unread');
              return Promise.resolve();
          }
      }
      const historyStorage = this.getHistoryStorage(peerId, threadId || monoforumThreadId);
      // The server call is the only thing that may be redundant when
      // `triedToReadMaxId >= maxId`. The local apply must always run because the
      // user can scroll into messages whose mid <= a previously-read maxId
      // (e.g. messages loaded later, or scrolling up after a fast jump to bottom).
      // Without this, the unread counter "freezes" mid-scroll on high-volume chats.
      const suppressServerRead = this.appUgramManager.shouldSuppressReadReceipts();
      const offline = this.isOffline();
      const skipServerCall = suppressServerRead || offline || historyStorage.triedToReadMaxId >= maxId || !!historyStorage.readPromise;
      let apiPromise;
      if(monoforumThreadId) {
          if(!skipServerCall) {
              apiPromise = this.apiManager.invokeApi('messages.readSavedHistory', {
                  parent_peer: this.appPeersManager.getInputPeerById(peerId),
                  peer: this.appPeersManager.getInputPeerById(monoforumThreadId),
                  max_id: getServerMessageId(maxId)
              });
          }
          this.apiUpdatesManager.processLocalUpdate({
              _: 'updateReadMonoForumInbox',
              read_max_id: maxId,
              channel_id: peerId.toChatId(),
              saved_peer_id: this.appPeersManager.getOutputPeer(monoforumThreadId)
          });
      }
      else if(threadId) {
          if(!skipServerCall) {
              apiPromise = this.apiManager.invokeApi('messages.readDiscussion', {
                  peer: this.appPeersManager.getInputPeerById(peerId),
                  msg_id: getServerMessageId(threadId),
                  read_max_id: getServerMessageId(maxId)
              });
              // apiPromise = new Promise<void>((resolve) => resolve());
          }
          if(peerId.isAnyChat()) {
              this.apiUpdatesManager.processLocalUpdate({
                  _: 'updateReadChannelDiscussionInbox',
                  channel_id: peerId.toChatId(),
                  top_msg_id: threadId,
                  read_max_id: maxId
              });
          }
          else {
              this.apiUpdatesManager.processLocalUpdate({
                  _: 'updateReadHistoryInbox',
                  peer: this.appPeersManager.getOutputPeer(peerId),
                  top_msg_id: threadId,
                  max_id: maxId,
                  still_unread_count: 0,
                  pts: undefined,
                  pts_count: undefined
              });
          }
      }
      else if(this.appPeersManager.isChannel(peerId)) {
          if(!skipServerCall) {
              apiPromise = this.apiManager.invokeApi('channels.readHistory', {
                  channel: this.appChatsManager.getChannelInput(peerId.toChatId()),
                  max_id: getServerMessageId(maxId)
              });
          }
          this.apiUpdatesManager.processLocalUpdate({
              _: 'updateReadChannelInbox',
              max_id: maxId,
              channel_id: peerId.toChatId(),
              still_unread_count: undefined,
              pts: undefined
          });
      }
      else {
          if(!skipServerCall) {
              apiPromise = this.apiManager.invokeApi('messages.readHistory', {
                  peer: this.appPeersManager.getInputPeerById(peerId),
                  max_id: getServerMessageId(maxId)
              }).then((affectedMessages) => {
                  processLocalPtsUpdate(this.apiUpdatesManager, affectedMessages);
              });
          }
          this.apiUpdatesManager.processLocalUpdate({
              _: 'updateReadHistoryInbox',
              max_id: maxId,
              peer: this.appPeersManager.getOutputPeer(peerId),
              still_unread_count: undefined,
              pts: undefined,
              pts_count: undefined
          });
      }
      this.rootScope.dispatchEvent('notification_reset', peerId);
      if(offline) {
          if(!suppressServerRead) {
              const threadKey = monoforumThreadId || threadId || 0;
              return this.getOfflineOutbox().enqueue({
                  kind: 'read_history',
                  coalesceKey: `read:${peerId}:${threadKey}`,
                  peerId,
                  threadId: threadId || undefined,
                  payload: {
                      peerId,
                      maxId,
                      threadId: threadId || undefined,
                      monoforumThreadId: monoforumThreadId || undefined
                  }
              }).then(noop);
          }
          return Promise.resolve();
      }
      // Track the highest maxId we've locally applied so future overlapping calls
      // can correctly decide whether the server call is still needed.
      if(!suppressServerRead && !(historyStorage.triedToReadMaxId >= maxId)) {
          historyStorage.triedToReadMaxId = maxId;
      }
      if(historyStorage.readPromise) {
          return historyStorage.readPromise;
      }
      if(!apiPromise) {
          // The server call was intentionally skipped; local read state was already applied above.
          return Promise.resolve();
      }
      apiPromise.finally(() => {
          delete historyStorage.readPromise;
          const {readMaxId} = historyStorage;
          this.log('readHistory: promise finally', maxId, readMaxId);
          if(readMaxId > maxId) {
              this.readHistory({peerId, maxId: readMaxId, threadId, force: true});
          }
      });
      return historyStorage.readPromise = apiPromise;
  }

  async replayOfflineReadHistory(item) {
      if(this.appUgramManager?.shouldSuppressReadReceipts?.()) {
          return;
      }
      const {peerId, maxId = 0, threadId, monoforumThreadId} = item.payload;
      if(monoforumThreadId) {
          await this.apiManager.invokeApi('messages.readSavedHistory', {
              parent_peer: this.appPeersManager.getInputPeerById(peerId),
              peer: this.appPeersManager.getInputPeerById(monoforumThreadId),
              max_id: getServerMessageId(maxId)
          });
      }
      else if(threadId) {
          await this.apiManager.invokeApi('messages.readDiscussion', {
              peer: this.appPeersManager.getInputPeerById(peerId),
              msg_id: getServerMessageId(threadId),
              read_max_id: getServerMessageId(maxId)
          });
      }
      else if(this.appPeersManager.isChannel(peerId)) {
          await this.apiManager.invokeApi('channels.readHistory', {
              channel: this.appChatsManager.getChannelInput(peerId.toChatId()),
              max_id: getServerMessageId(maxId)
          });
      }
      else {
          const affectedMessages = await this.apiManager.invokeApi('messages.readHistory', {
              peer: this.appPeersManager.getInputPeerById(peerId),
              max_id: getServerMessageId(maxId)
          });
          if(affectedMessages) {
              processLocalPtsUpdate(this.apiUpdatesManager, affectedMessages);
          }
      }
      const historyStorage = this.getHistoryStorage(peerId, threadId || monoforumThreadId);
      if(historyStorage && !(historyStorage.triedToReadMaxId >= maxId)) {
          historyStorage.triedToReadMaxId = maxId;
      }
  }

  markRead({peerId, threadId, monoforumThreadId, messageIds, maxMessageId, force}) {
      if(messageIds) return this.readMessages(peerId, messageIds);
      const maxId = maxMessageId ?? this.getHistoryStorage(peerId, threadId).maxId;
      if(maxId || maxMessageId !== undefined) {
          return this.readHistory({peerId, threadId, monoforumThreadId, maxId, force});
      }
  }

  getUnreadMentionsKey({peerId, threadId, isReaction, isPollVote}) {
      return peerId +
          (threadId ? `_${threadId}` : '') +
          (isReaction ? '_reaction' : '') +
          (isPollVote ? '_pollvote' : '');
  }

  getDialogUnreadMentions(dialog, isReaction, isPollVote) {
      if(!dialog)
          return undefined;
      if(isPollVote)
          return dialog.unread_poll_votes_count;
      if(isReaction)
          return dialog.unread_reactions_count;
      return dialog.unread_mentions_count;
  }

  fixDialogUnreadMentionsIfNoMessage({peerId, threadId, isReaction, isPollVote, force}) {
      const dialog = this.dialogsStorage.getAnyDialog(peerId, threadId);
      if(force || this.getDialogUnreadMentions(dialog, isReaction, isPollVote)) {
          this.reloadConversationOrTopic(peerId);
      }
  }

  modifyCachedMentions(options) {
      const {mid, add} = options;
      const slicedArray = this.unreadMentions[this.getUnreadMentionsKey(options)];
      if(!slicedArray)
          return;
      if(add) {
          if(slicedArray.first.isEnd(SliceEnd.Top)) {
              slicedArray.insertSlice([mid]);
          }
      }
      else if(mid) {
          slicedArray.delete(mid);
      }
      else { // clear it
          slicedArray.slices.splice(1, Infinity);
          slicedArray.first.length = 0;
          slicedArray.first.setEnd(SliceEnd.Both);
      }
  }

  modifyCachedMentionsAndSave(options) {
      const dialog = this.dialogsStorage.getAnyDialog(options.peerId, options.threadId);
      if(!dialog) {
          return;
      }
      const releaseUnreadCount = this.dialogsStorage.prepareDialogUnreadCountModifying(dialog);
      const a = [
          [options.addMention, 'unread_mentions_count'],
          [options.addReaction, 'unread_reactions_count'],
          [options.addPollVote, 'unread_poll_votes_count']
      ];
      a.forEach(([add, key]) => {
          if(add === undefined) {
              return;
          }
          if(add)
              dialog[key] += +add;
          else
              dialog[key] = Math.max(0, dialog[key] - Math.max(1, +add));
          this.modifyCachedMentions(Object.assign(Object.assign({}, options), {threadId: isForumTopic(dialog) ? options.threadId : undefined, isReaction: key === 'unread_reactions_count', isPollVote: key === 'unread_poll_votes_count', add: !!add}));
      });
      releaseUnreadCount();
      this.rootScope.dispatchEvent('dialog_unread', {peerId: options.peerId, dialog});
      this.dialogsStorage.setDialogToState(dialog);
  }

  fixUnreadMentionsCountIfNeeded({peerId, threadId, slicedArray, isReaction, isPollVote}) {
      const dialog = this.dialogsStorage.getAnyDialog(peerId, threadId);
      if(!slicedArray.length && this.getDialogUnreadMentions(dialog, isReaction, isPollVote)) {
          this.reloadConversationOrTopic(peerId);
      }
  }

  goToNextMention(options) {
      /* this.getUnreadMentions(peerId, 1, 2, 0).then((messages) => {
        console.log(messages);
      }); */
      var _a;
      var _b;
      const key = this.getUnreadMentionsKey(options);
      const promise = this.goToNextMentionPromises[key];
      if(promise) {
          return promise;
      }
      const slicedArray = (_a = (_b = this.unreadMentions)[key]) !== null && _a !== void 0 ? _a : (_b[key] = new SlicedArray());
      const length = slicedArray.length;
      const isTopEnd = slicedArray.first.isEnd(SliceEnd.Top);
      if(!length && isTopEnd) {
          this.fixUnreadMentionsCountIfNeeded(Object.assign(Object.assign({}, options), {slicedArray}));
          return Promise.resolve();
      }
      let loadNextPromise = Promise.resolve();
      if(!isTopEnd && length < 25) {
          loadNextPromise = this.loadNextMentions(options);
      }
      return this.goToNextMentionPromises[key] = loadNextPromise.then(() => {
          const last = slicedArray.last;
          const mid = last && last[last.length - 1];
          const isTopEnd = slicedArray.first.isEnd(SliceEnd.Top);
          if(mid) {
              slicedArray.delete(mid);
              // Note that the isTopEnd gets reset when the slice becomes empty, so we're using the cached isTopEnd from above
              if(options.isPollVote && isTopEnd && !slicedArray.length) {
                  this.onUnreadPollVotesTraversalEnd(Object.assign(Object.assign({}, options), {slicedArray}));
              }
              return mid;
          }
          else {
              this.fixUnreadMentionsCountIfNeeded(Object.assign(Object.assign({}, options), {slicedArray}));
          }
      }).finally(() => {
          delete this.goToNextMentionPromises[key];
      });
  }

  onUnreadPollVotesTraversalEnd(options) {
      const dialog = this.dialogsStorage.getAnyDialog(options.peerId, options.threadId);
      if(this.getDialogUnreadMentions(dialog, options.isReaction, options.isPollVote)) {
          this.readMentions(options.peerId, options.threadId, options.isReaction, options.isPollVote).catch(noop);
      }
  }

  loadNextMentions(options) {
      const {peerId} = options;
      const slicedArray = this.unreadMentions[this.getUnreadMentionsKey(options)];
      const maxId = slicedArray.first[0] || 1;
      const backLimit = 50;
      const addOffset = -backLimit;
      const limit = backLimit;
      return this.getUnreadMentions(Object.assign(Object.assign({}, options), {offsetId: maxId, addOffset, limit}))
          .then((messages) => {
          this.mergeHistoryResult({
              slicedArray,
              historyResult: messages,
              offsetId: maxId === 1 ? 0 : maxId,
              limit,
              addOffset,
              peerId
          });
      });
  }

  getUnreadMentions({peerId, offsetId, addOffset, limit, maxId = 0, minId = 0, threadId, isReaction, isPollVote}) {
      const method = isPollVote ?
          'messages.getUnreadPollVotes' :
          isReaction ? 'messages.getUnreadReactions' : 'messages.getUnreadMentions';
      return this.apiManager.invokeApiSingleProcess({
          method,
          params: {
              peer: this.appPeersManager.getInputPeerById(peerId),
              offset_id: getServerMessageId(offsetId),
              add_offset: addOffset,
              limit,
              max_id: getServerMessageId(maxId),
              min_id: getServerMessageId(minId),
              top_msg_id: threadId ? getServerMessageId(threadId) : undefined
          },
          processResult: (messagesMessages) => {
              assumeType(messagesMessages);
              this.saveApiResult(messagesMessages);
              return messagesMessages;
          }
      });
  }

  readMessages(peerId, msgIds) {
      if(DO_NOT_READ_HISTORY) {
          return Promise.resolve();
      }
      msgIds = msgIds.filter((mid) => (!this.isEphemeralMessageId(mid) &&
          !this.isEphemeralMessage(this.getMessageByPeer(peerId, mid))));
      if(!msgIds.length) {
          return Promise.resolve();
      }
      // Inspect the messages BEFORE we strip the local-form mids: we need to
      // know whether any of them are mentions or carry unread reactions, so we
      // can issue the dedicated server-side "mark mentions/reactions as read"
      // calls. `messages.readMessageContents` only clears `media_unread` for
      // specific mids — it does NOT decrement the chat's `unread_mentions_count`
      // / `unread_reactions_count` counters on the server (those are tracked
      // separately and are reset only by `messages.readMentions` /
      // `messages.readReactions`). Without that, after reload the server keeps
      // reporting the old badge — exactly what issue #380 describes.
      const isForum = this.appPeersManager.isForum(peerId);
      const isBotforum = this.appPeersManager.isBotforum(peerId);
      let mentionsRead = 0;
      let reactionsRead = 0;
      // For a forum/botforum these reads happen inside a single topic; derive its
      // id from the messages so the server-side reset is scoped to that topic.
      let threadId;
      for(const mid of msgIds) {
          const message = this.getMessageByPeer(peerId, mid);
          if(!message)
              continue;
          if(isMentionUnread(message))
              ++mentionsRead;
          if(getUnreadReactions(message))
              ++reactionsRead;
          if((isForum || isBotforum) && !threadId) {
              threadId = getMessageThreadId(message, {isForum, isBotforum});
          }
      }
      // Capture the badge state BEFORE processLocalUpdate (called below) flips
      // our local counters to 0 — otherwise the follow-up readMentions would
      // always be skipped and the server-side counter would stay stale. In a
      // forum topic the mention/reaction counters live on the TOPIC dialog (the
      // parent channel dialog tracks them per-topic, not aggregated), so read the
      // badge from the topic — otherwise reactions in topics never get reset.
      const dialog = this.dialogsStorage.getAnyDialog(peerId, threadId);
      // The chat-wide reset reads every mention / reaction of the chat, so it only follows when
      // these messages are the last unread ones — otherwise it would also read the ones the user
      // has not reached yet (jumping to the oldest unread reaction must keep the newer ones unread).
      const resetMentions = !!mentionsRead && dialog?.unread_mentions_count > 0 && dialog.unread_mentions_count <= mentionsRead;
      const resetReactions = !!reactionsRead && dialog?.unread_reactions_count > 0 && dialog.unread_reactions_count <= reactionsRead;
      const suppressServerRead = this.appUgramManager.shouldSuppressReadReceipts();
      msgIds = msgIds.map((mid) => getServerMessageId(mid));
      let promise, update;
      if(peerId.isAnyChat() && this.appPeersManager.isChannel(peerId)) {
          const channelId = peerId.toChatId();
          update = {
              _: 'updateChannelReadMessagesContents',
              channel_id: channelId,
              messages: msgIds
          };
          promise = suppressServerRead ? Promise.resolve() :
              this.apiManager.invokeApi('channels.readMessageContents', {
                  channel: this.appChatsManager.getChannelInput(channelId),
                  id: msgIds
              });
      }
      else {
          update = {
              _: 'updateReadMessagesContents',
              messages: msgIds,
              pts: undefined,
              pts_count: undefined
          };
          promise = suppressServerRead ? Promise.resolve() : this.apiManager.invokeApi('messages.readMessageContents', {
              id: msgIds
          }).then((affectedMessages) => {
              update.pts = affectedMessages.pts;
              update.pts_count = affectedMessages.pts_count;
              this.apiUpdatesManager.processLocalUpdate(update);
          });
      }
      this.apiUpdatesManager.processLocalUpdate(update);
      if(resetMentions || resetReactions) {
          const followUps = [promise];
          if(resetMentions) {
              followUps.push(this.readMentions(peerId, threadId).catch(noop));
          }
          if(resetReactions) {
              followUps.push(this.readMentions(peerId, threadId, true).catch(noop));
          }
          promise = Promise.all(followUps).then(() => { });
      }
      return promise;
  }

  async readMentions(peerId, threadId, isReaction, isPollVote) {
      if(DO_NOT_READ_HISTORY) {
          return;
      }
      if(this.appUgramManager.shouldSuppressReadReceipts()) {
          return false;
      }
      const method = isPollVote ?
          'messages.readPollVotes' :
          isReaction ? 'messages.readReactions' : 'messages.readMentions';
      return this.apiManager.invokeApi(method, {
          peer: this.appPeersManager.getInputPeerById(peerId),
          top_msg_id: threadId ? getServerMessageId(threadId) : undefined
      }).then((affectedHistory) => {
          processLocalPtsUpdate(this.apiUpdatesManager, affectedHistory);
          if(!affectedHistory.offset) {
              const dialog = this.dialogsStorage.getAnyDialog(peerId, threadId);
              const modifyOptions = {
                  peerId,
                  threadId,
                  mid: undefined
              };
              if(isPollVote)
                  modifyOptions.addPollVote = -dialog.unread_poll_votes_count;
              else if(isReaction)
                  modifyOptions.addReaction = -dialog.unread_reactions_count;
              else
                  modifyOptions.addMention = -dialog.unread_mentions_count;
              this.modifyCachedMentionsAndSave(modifyOptions);
              return true;
          }
          return this.readMentions(peerId, threadId, isReaction, isPollVote);
      });
  }

  incrementMaxSeenId(maxId) {
      if(!maxId ||
          this.isEphemeralMessageId(maxId) ||
          !(!this.maxSeenId || maxId > this.maxSeenId)) {
          return false;
      }
      this.maxSeenId = maxId;
      this.appStateManager.pushToState('maxSeenMsgId', maxId);
      if(this.isOffline()) {
          return;
      }
      this.apiManager.invokeApi('messages.receivedMessages', {
          max_id: getServerMessageId(maxId)
      });
  }

  async getMessageReactionsListAndReadParticipants(message, limit, reaction, offset, skipReadParticipants, skipReactionsList) {
      const emptyMessageReactionsList = {
          reactions: [],
          count: 0,
          next_offset: undefined
      };
      if(isEphemeralMessageId(message === null || message === void 0 ? void 0 : message.mid) ||
          ((message === null || message === void 0 ? void 0 : message._) === 'message' && message.pFlags.ephemeral)) {
          return {
              reactions: emptyMessageReactionsList.reactions,
              reactionsCount: emptyMessageReactionsList.count,
              readParticipantDates: [],
              combined: [],
              nextOffset: emptyMessageReactionsList.next_offset
          };
      }
      const canViewMessageReadParticipants = await this.canViewMessageReadParticipants(message);
      limit !== null && limit !== void 0 ? limit : (limit = canViewMessageReadParticipants ? 100 : 50);
      return Promise.all([
          canViewMessageReadParticipants && !reaction && !skipReadParticipants ? this.getMessageReadParticipants(message.peerId, message.mid).catch(() => []) : [],
          !skipReactionsList ? this.appReactionsManager.getMessageReactionsList(message.peerId, message.mid, limit, reaction, offset).catch((err) => emptyMessageReactionsList) : emptyMessageReactionsList
      ]).then(([readParticipantDates, messageReactionsList]) => {
          const filteredReadParticipants = readParticipantDates.slice();
          forEachReverse(filteredReadParticipants, ({user_id}, idx, arr) => {
              if(messageReactionsList.reactions.some((reaction) => this.appPeersManager.getPeerId(reaction.peer_id) === user_id.toPeerId())) {
                  arr.splice(idx, 1);
              }
          });
          let combined = messageReactionsList.reactions.map((reaction) => {
              return {
                  peerId: this.appPeersManager.getPeerId(reaction.peer_id),
                  reaction: reaction.reaction,
                  date: reaction.date,
                  isMyReaction: !!reaction.pFlags.my
              };
          });
          combined = combined.concat(filteredReadParticipants.map(({user_id, date}) => ({date, peerId: user_id.toPeerId()})));
          return {
              reactions: messageReactionsList.reactions,
              reactionsCount: messageReactionsList.count,
              readParticipantDates: readParticipantDates,
              combined: combined,
              nextOffset: messageReactionsList.next_offset
          };
      });
  }

  getMessageReadParticipants(peerId, mid) {
      if(this.isEphemeralMessageId(mid) ||
          this.isEphemeralMessage(this.getMessageByPeer(peerId, mid))) {
          return Promise.resolve([]);
      }
      return this.apiManager.invokeApiSingle('messages.getMessageReadParticipants', {
          peer: this.appPeersManager.getInputPeerById(peerId),
          msg_id: getServerMessageId(mid)
      }).then((readParticipantDates) => {
          readParticipantDates.forEach((readParticipantDate) => readParticipantDate.user_id = readParticipantDate.user_id.toUserId());
          return readParticipantDates;
      });
  }

  getOutboxReadDate(peerId, mid) {
      if(this.isEphemeralMessageId(mid) ||
          this.isEphemeralMessage(this.getMessageByPeer(peerId, mid))) {
          return Promise.reject(makeError('UNKNOWN'));
      }
      return this.apiManager.invokeApiSingle('messages.getOutboxReadDate', {
          peer: this.appPeersManager.getInputPeerById(peerId),
          msg_id: getServerMessageId(mid)
      });
  }

  async canViewMessageReadParticipants(message) {
      if(!message ||
          this.isEphemeralMessage(message) ||
          message.pFlags.is_outgoing ||
          !message.pFlags.out ||
          message.pFlags.unread ||
          message.peerId === this.appPeersManager.peerId ||
          this.appPeersManager.isBroadcast(message.peerId) ||
          this.appPeersManager.isMonoforum(message.peerId) ||
          this.appPeersManager.isBot(message.peerId) ||
          message.pFlags.is_scheduled) {
          return false;
      }
      const appConfig = await this.apiManager.getAppConfig();
      const diff = tsNow(true) - message.date;
      if(message.peerId.isUser()) {
          const userFull = await this.appProfileManager.getProfile(message.peerId.toUserId());
          return diff < appConfig.pm_read_date_expire_period && !userFull.pFlags.read_dates_private;
      }
      const chat = this.appChatsManager.getChat(message.peerId.toChatId());
      return chat.participants_count <= appConfig.chat_read_mark_size_threshold &&
          diff < appConfig.chat_read_mark_expire_period;
  }

  incrementMessageViews(peerId, mids) {
      mids = mids.filter((mid) => (!this.isEphemeralMessageId(mid) &&
          !this.isEphemeralMessage(this.getMessageByPeer(peerId, mid))));
      if(!mids.length) {
          return;
      }
      if(this.appUgramManager.shouldSuppressMessageViews()) {
          return Promise.resolve();
      }
      return this.apiManager.invokeApiSingle('messages.getMessagesViews', {
          peer: this.appPeersManager.getInputPeerById(peerId),
          id: mids.map((mid) => getServerMessageId(mid)),
          increment: true
      }).then((views) => {
          this.appPeersManager.saveApiPeers(views);
          for(let i = 0, length = mids.length; i < length; ++i) {
              this.apiUpdatesManager.processLocalUpdate({
                  _: 'updateChannelMessageViews',
                  channel_id: peerId.toChatId(),
                  id: mids[i],
                  views: views.views[i].views
              });
          }
      });
  }

  async notifyAboutMessage(message, options = {}) {
      const peerId = this.getMessagePeer(message);
      if(await this.appPeersManager.isPeerRestricted(peerId)) {
          return;
      }
      const tab = await this.appNotificationsManager.getNotificationTab(peerId);
      const port = MTProtoMessagePort.getInstance();
      port.invokeVoid('notificationBuild', Object.assign({message, accountNumber: this.getAccountNumber(), isOtherTabActive: tab ? !!tab.state.idleStartTime : true}, options), tab === null || tab === void 0 ? void 0 : tab.source);
  }

  batchUpdateViews(batch) {
      const toDispatch = [];
      const map = this.getMessagesFromMap(batch);
      for(const [message] of map) {
          toDispatch.push({
              peerId: message.peerId,
              mid: message.mid,
              views: message.views
          });
      }
      return toDispatch;
  }

  batchUpdateReactions(batch) {
      var _a, _b, _c;
      const toDispatch = [];
      const map = this.getMessagesFromMap(batch);
      for(const [message, previousReactions] of map) {
          const results = (_b = (_a = message.reactions) === null || _a === void 0 ? void 0 : _a.results) !== null && _b !== void 0 ? _b : [];
          const previousResults = (_c = previousReactions === null || previousReactions === void 0 ? void 0 : previousReactions.results) !== null && _c !== void 0 ? _c : [];
          const changedResults = results.filter((reactionCount) => {
              const previousReactionCount = previousResults.find((_reactionCount) => reactionsEqual(_reactionCount.reaction, reactionCount.reaction));
              return (message.pFlags.out && (!previousReactionCount ||
                  reactionCount.count > previousReactionCount.count)) || (reactionCount.chosen_order !== undefined && (!previousReactionCount ||
                  previousReactionCount.chosen_order === undefined));
          });
          const removedResults = previousResults.filter((reactionCount) => {
              return !results.some((_reactionCount) => reactionsEqual(_reactionCount.reaction, reactionCount.reaction));
          });
          toDispatch.push({message, changedResults, removedResults});
      }
      return toDispatch;
  }

  flushReadMetrics() {
      this.readMetricsFlushTimeout = undefined;
      if(this.appUgramManager.shouldSuppressReadMetrics()) {
          this.readMetricsPending = new Map();
          return;
      }
      const pending = this.readMetricsPending;
      this.readMetricsPending = new Map();
      pending.forEach((metrics, peerId) => {
          metrics = metrics.filter((metric) => !this.isEphemeralMessageId(metric.msg_id));
          if(!metrics.length) {
              return;
          }
          this.apiManager.invokeApi('messages.reportReadMetrics', {
              peer: this.appPeersManager.getInputPeerById(peerId),
              metrics: metrics.map((metric) => (Object.assign(Object.assign({}, metric), {_: 'inputMessageReadMetric', msg_id: getServerMessageId(metric.msg_id)})))
          }).catch(() => { });
      });
  }

  queueDeliveryReport(peerId, mid, until) {
    if(until < tsNow(true) + this.timeManager.getServerTimeOffset()) return;
    const pending = this.pendingDeliveries ??= new Map();
    if(!pending.size) {
      queueMicrotask(() => {
        for(const [peer, ids] of pending) {
          const mids = [...ids];
          for(let start = 0; start < mids.length; start += 50) {
            this.reportMessagesDelivery(peer, mids.slice(start, start + 50))
            .catch((error) => this.log.warn('reportMessagesDelivery', error));
          }
        }
        pending.clear();
      });
    }
    if(!pending.has(peerId)) pending.set(peerId, new Set());
    pending.get(peerId).add(mid);
  }

  reportMessagesDelivery(peerId, mids, {push = false} = {}) {
      mids = (mids || []).filter((mid) => !this.isEphemeralMessageId(mid) &&
          !this.isEphemeralMessage(this.getMessageByPeer(peerId, mid)));
      if(!mids.length) {
          return Promise.resolve(true);
      }
      const flags = push ? 1 : 0;
      return this.apiManager.invokeApiSingle('messages.reportMessagesDelivery', {
          flags,
          push: push || undefined,
          peer: this.appPeersManager.getInputPeerById(peerId),
          id: mids.map((mid) => getServerMessageId(mid))
      });
  }

  reportReadMetrics(peerId, metric) {
      if(this.appUgramManager.shouldSuppressReadMetrics() ||
          this.isEphemeralMessageId(metric.msg_id) ||
          this.isEphemeralMessage(this.getMessageByPeer(peerId, metric.msg_id))) {
          return;
      }
      let metrics = this.readMetricsPending.get(peerId);
      if(!metrics) {
          this.readMetricsPending.set(peerId, metrics = []);
      }
      metrics.push(metric);
      if(this.readMetricsFlushTimeout === undefined) {
          this.readMetricsFlushTimeout = ctx.setTimeout(this.flushReadMetrics, 5000);
      }
  }

  pushBatchUpdate(event, callback, key, getElementCallback) {
      let details = this.batchUpdates[event];
      if(!details) {
          // @ts-ignore
          details = this.batchUpdates[event] = {
              callback,
              batch: new Map()
          };
      }
      if(!details.batch.has(key)) {
          // @ts-ignore
          details.batch.set(key, getElementCallback ? getElementCallback() : undefined);
          this.batchUpdatesDebounced();
      }
  }
}
