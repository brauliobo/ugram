import {SliceEnd} from '@helpers/slicedArray';
import copy from '@helpers/object/copy';
import getObjectKeysAndSort from '@helpers/object/getObjectKeysAndSort';
import deepEqual from '@helpers/object/deepEqual';
import getServerMessageId from '@appManagers/utils/messageId/getServerMessageId';
import noop from '@helpers/noop';
import MTProtoMessagePort from '@lib/mainWorker/mainMessagePort';
import getPeerActiveUsernames from '@appManagers/utils/peers/getPeerActiveUsernames';
import getMessageThreadId from '@appManagers/utils/messages/getMessageThreadId';
import callbackify from '@helpers/callbackify';
import {joinDeepPath} from '@helpers/object/setDeepProperty';
import {isForumTopic, isSavedDialog, isDialog} from '@appManagers/utils/dialogs/isDialog';
import getDialogKey from '@appManagers/utils/dialogs/getDialogKey';
import getUnreadReactions from '@appManagers/utils/messages/getUnreadReactions';
import isMentionUnread from '@appManagers/utils/messages/isMentionUnread';
import {increment} from '@lib/storages/monoforumDialogs';
import {isTempId} from '@appManagers/utils/messages/isTempId';
import reactionsEqual from '@appManagers/utils/reactions/reactionsEqual';

export class MessagesStatusUpdatesMixin {
  onUpdateMessageReactions(update) {
      const {peer, msg_id, top_msg_id, saved_peer_id, reactions} = update;
      const channelId = peer.channel_id;
      const mid = this.appMessagesIdsManager.generateMessageId(msg_id, channelId);
      const threadId = this.appMessagesIdsManager.generateMessageId(top_msg_id, channelId);
      const peerId = this.appPeersManager.getPeerId(peer);
      const monoforumThreadId = this.getMonoforumThreadId(peerId, saved_peer_id);
      const message = this.getMessageByPeer(peerId, mid);
      // TODO: Check if we can avoid refetching the dialog in case we have enough messages to measure the changes ourselves
      if(monoforumThreadId)
          this.monoforumDialogsStorage.updateDialogIfExists(peerId, monoforumThreadId);
      if(!message) {
          this.fixDialogUnreadMentionsIfNoMessage({peerId, threadId, force: true});
          return;
      }
      const modifyUnreadReactions = (add) => {
          this.modifyCachedMentionsAndSave({
              peerId,
              mid: message.mid,
              threadId,
              addReaction: add
          });
      };
      const recentReactions = reactions === null || reactions === void 0 ? void 0 : reactions.recent_reactions;
      const previousReactions = message.reactions;
      const previousRecentReactions = previousReactions === null || previousReactions === void 0 ? void 0 : previousReactions.recent_reactions;
      const isUnread = recentReactions === null || recentReactions === void 0 ? void 0 : recentReactions.some((reaction) => reaction.pFlags.unread);
      const wasUnread = !!(previousRecentReactions === null || previousRecentReactions === void 0 ? void 0 : previousRecentReactions.some((reaction) => reaction.pFlags.unread));
      if((recentReactions === null || recentReactions === void 0 ? void 0 : recentReactions.length) && message.pFlags.out) { // * if user added a reaction to our message
          const recentReaction = recentReactions[recentReactions.length - 1];
          if(this.appPeersManager.getPeerId(recentReaction.peer_id) !== this.appPeersManager.peerId && (!previousRecentReactions ||
              previousRecentReactions.length <= recentReactions.length) && (!previousRecentReactions ||
              !deepEqual(recentReaction, previousRecentReactions[previousRecentReactions.length - 1])) && isUnread !== wasUnread) {
              this.getNotifyPeerSettings(peerId).then(({muted, peerTypeNotifySettings}) => {
                  if( /* muted ||  */!peerTypeNotifySettings.show_previews)
                      return;
                  this.notifyAboutMessage(message, {
                      peerReaction: recentReaction,
                      peerTypeNotifySettings
                  });
              });
          }
      }
      if(message.pFlags.out && isUnread !== wasUnread) {
          modifyUnreadReactions(isUnread);
          // Forum / botforum: keep the parent forum dialog's aggregate reaction
          // badge in sync when a topic reaction is read (mirrors the mention
          // propagation in onUpdateReadHistory / onUpdateReadMessagesContents).
          if(!isUnread && threadId && (this.appPeersManager.isForum(peerId) || this.appPeersManager.isBotforum(peerId))) {
              const parentDialog = this.getDialogOnly(peerId);
              if(parentDialog && parentDialog.unread_reactions_count > 0) {
                  const releaseParent = this.dialogsStorage.prepareDialogUnreadCountModifying(parentDialog);
                  parentDialog.unread_reactions_count = Math.max(0, parentDialog.unread_reactions_count - 1);
                  releaseParent();
                  this.rootScope.dispatchEvent('dialog_unread', {peerId, dialog: parentDialog});
                  this.dialogsStorage.setDialogToState(parentDialog);
              }
          }
      }
      // tdesktop parity (MessageReactions::change): when a server reaction update carries
      // `pFlags.min`, preserve our locally known `chosen_order` so our own reaction highlight
      // does not disappear on channel/group reaction refreshes.
      let mergedReactions = reactions;
      if(reactions?.pFlags?.min && previousReactions?.results?.length && Array.isArray(reactions.results)) {
          mergedReactions = copy(reactions);
          for(const nextCount of mergedReactions.results) {
              if(nextCount.chosen_order !== undefined) {
                  continue;
              }
              const prevCount = previousReactions.results.find((entry) => reactionsEqual(entry.reaction, nextCount.reaction));
              if(prevCount && prevCount.chosen_order !== undefined) {
                  nextCount.chosen_order = prevCount.chosen_order;
              }
          }
      }
      const key = message.peerId + '_' + message.mid;
      this.pushBatchUpdate('messages_reactions', this.batchUpdateReactions, key, () => copy(message.reactions));
      this.modifyMessage(message, (message) => {
          message.reactions = mergedReactions;
      }, undefined, update.local);
  }

  onUpdateDialogUnreadMark(update) {
      var _a;
      // this.log('updateDialogUnreadMark', update);
      if(update.peer._ !== 'dialogPeer') {
          return;
      }
      const peerId = this.appPeersManager.getPeerId(update.peer.peer);
      const monoforumThreadId = this.getMonoforumThreadId(peerId, update.saved_peer_id);
      const dialog = this.getDialogOnly(peerId);
      if(!dialog) {
          this.scheduleHandleNewDialogs(peerId);
      }
      else if(monoforumThreadId) {
          this.monoforumDialogsStorage.updateDialogUnreadMark({
              parentPeerId: peerId,
              peerId: monoforumThreadId,
              unread: !!((_a = update === null || update === void 0 ? void 0 : update.pFlags) === null || _a === void 0 ? void 0 : _a.unread)
          });
      }
      else {
          const releaseUnreadCount = this.dialogsStorage.prepareDialogUnreadCountModifying(dialog);
          if(!update.pFlags.unread) {
              delete dialog.pFlags.unread_mark;
          }
          else {
              dialog.pFlags.unread_mark = true;
          }
          releaseUnreadCount();
          // * refresh chat-folder membership: toggling unread_mark can move the
          // * dialog in/out of exclude_read folders, but the filter index isn't
          // * updated by the counter modify above. Without this, a read dialog
          // * lingers in an "Unread" folder after its unread_mark is cleared
          // * (e.g. from another client) until something else re-processes it.
          this.dialogsStorage.processDialogForFilters(dialog);
          this.dialogsStorage.setDialogToState(dialog);
          this.rootScope.dispatchEvent('dialogs_multiupdate', new Map([[peerId, {dialog}]]));
      }
  }

  onUpdateReadHistory(update) {
      const channelId = update.channel_id;
      const maxId = this.appMessagesIdsManager.generateMessageId(update.max_id || update.read_max_id, channelId);
      const threadId = this.appMessagesIdsManager.generateMessageId(update.top_msg_id, channelId);
      const peerId = channelId ? channelId.toPeerId(true) : this.appPeersManager.getPeerId(update.peer);
      const monoforumThreadId = this.getMonoforumThreadId(peerId, update.saved_peer_id);
      const isOut = update._ === 'updateReadHistoryOutbox' ||
          update._ === 'updateReadChannelOutbox' ||
          update._ === 'updateReadChannelDiscussionOutbox' ||
          update._ === 'updateReadMonoForumOutbox' ? true : undefined;
      const isForum = channelId ? this.appChatsManager.isForum(channelId) : false;
      const isBotforum = this.appPeersManager.isBotforum(peerId);
      const isMonoforum = channelId ? this.appChatsManager.isMonoforum(channelId) : false;
      const storage = this.getHistoryMessagesStorage(peerId);
      const history = getObjectKeysAndSort(storage, 'desc');
      const foundDialog = threadId && (isForum || isBotforum) ?
          this.dialogsStorage.getForumTopic(peerId, threadId) :
          this.getDialogOnly(peerId);
      const stillUnreadCount = update.still_unread_count;
      let newUnreadCount = 0;
      let newUnreadMentionsCount = 0;
      let foundAffected = false;
      // this.log.warn(dT(), 'read', peerId, isOut ? 'out' : 'in', maxId)
      const historyStorage = this.getHistoryStorage(peerId, threadId || monoforumThreadId);
      if(peerId.isUser() && isOut) {
          this.appUsersManager.forceUserOnline(peerId.toUserId());
      }
      if(threadId) {
          const repliesKey = this.threadsToReplies[peerId + '_' + threadId];
          if(repliesKey) {
              const [peerId, mid] = repliesKey.split('_');
              this.updateMessage(peerId.toPeerId(), +mid, 'replies_updated');
          }
      }
      const releaseUnreadCount = foundDialog && this.dialogsStorage.prepareDialogUnreadCountModifying(foundDialog);
      const readMaxId = this.getReadMaxIdIfUnread(peerId, threadId || monoforumThreadId);
      const monoforumDialogsTouched = {};
      // Forum: aggregate mention reads from a topic up to the parent forum dialog
      const isTopicRead = !!threadId && (isForum || isBotforum) && foundDialog && isForumTopic(foundDialog);
      let parentMentionDecrement = 0;
      for(let i = 0, length = history.length; i < length; i++) {
          const mid = history[i];
          if(mid > maxId) {
              continue;
          }
          const message = storage.get(mid);
          if(message.pFlags.out !== isOut) {
              continue;
          }
          const messageThreadId = getMessageThreadId(message, {isForum, isBotforum});
          if(threadId && messageThreadId !== threadId ||
              monoforumThreadId && messageThreadId !== monoforumThreadId) {
              continue;
          }
          const isUnread = message.pFlags.unread || (readMaxId && readMaxId < mid);
          if(!isUnread) {
              break;
          }
          // this.log.warn('read', messageId, isUnread, message)
          this.modifyMessage(message, (message) => {
              delete message.pFlags.unread;
          }, storage, true);
          foundAffected || (foundAffected = true);
          if(!message.pFlags.out && foundDialog) {
              if(stillUnreadCount === undefined) {
                  newUnreadCount = --foundDialog.unread_count;
              }
              if(isMentionUnread(message)) {
                  newUnreadMentionsCount = --foundDialog.unread_mentions_count;
                  this.modifyCachedMentions({peerId, mid: message.mid, add: false});
                  if(isTopicRead)
                      ++parentMentionDecrement;
              }
          }
          if(isMonoforum) {
              const monoforumDialog = this.monoforumDialogsStorage.getDialogByParent(peerId, messageThreadId);
              if(!message.pFlags.out && monoforumDialog) {
                  monoforumDialogsTouched[monoforumDialog.peerId] = monoforumDialog;
                  increment(monoforumDialog, 'unread_count', -1);
                  if(isMentionUnread(message)) {
                      increment(monoforumDialog, 'unread_reactions_count', -1);
                  }
              }
          }
          this.rootScope.dispatchEvent('notification_cancel', `msg_${this.getAccountNumber()}_${peerId}_${mid}`);
      }
      // * the loop above can only reach messages that are in memory, which is not the case for a read
      // * that arrives from another client for a peer whose history hasn't been loaded yet.
      // * Only a whole-peer read can be applied as a range — a thread one shares the message id space
      // * with the rest of the peer, so it would cancel notifications of threads nobody has read
      if(!isOut && !threadId && !monoforumThreadId) {
          this.rootScope.dispatchEvent('notification_cancel_up_to', {
              accountNumber: this.getAccountNumber(),
              peerId,
              maxId
          });
      }
      if(isOut)
          historyStorage.readOutboxMaxId = maxId;
      else
          historyStorage.readMaxId = maxId;
      if(foundDialog) {
          if(isOut)
              foundDialog.read_outbox_max_id = maxId;
          else
              foundDialog.read_inbox_max_id = maxId;
          if(!isOut) {
              let setCount;
              if(stillUnreadCount !== undefined) {
                  setCount = stillUnreadCount;
              }
              else if(newUnreadCount < 0 ||
                  maxId >= foundDialog.top_message ||
                  !readMaxId) {
                  setCount = 0;
              }
              else if(newUnreadCount && foundDialog.top_message > maxId) {
                  setCount = newUnreadCount;
              }
              if(setCount !== undefined) {
                  foundDialog.unread_count = setCount;
              }
              if(newUnreadMentionsCount < 0 || !foundDialog.unread_count) {
                  foundDialog.unread_mentions_count = 0;
              }
          }
          releaseUnreadCount === null || releaseUnreadCount === void 0 ? void 0 : releaseUnreadCount();
          this.dialogsStorage.processDialogForFilters(foundDialog);
          this.rootScope.dispatchEvent('dialog_unread', {peerId, dialog: foundDialog});
          this.dialogsStorage.setDialogToState(foundDialog);
          if(!foundAffected && stillUnreadCount === undefined && !isOut && foundDialog.unread_count) {
              if(isForumTopic(foundDialog)) {
                  this.dialogsStorage.getForumTopicById(peerId, threadId);
              }
              else {
                  this.reloadConversation(peerId);
              }
          }
      }
      if(foundAffected) {
          this.rootScope.dispatchEvent('messages_read');
      }
      // Forum: propagate the topic's mention reads to the parent forum dialog so
      // its mention badge stays in sync. Without this the parent shows a stale
      // count even after every mention in the topic was read.
      if(parentMentionDecrement > 0) {
          const parentDialog = this.getDialogOnly(peerId);
          if(parentDialog) {
              const releaseParent = this.dialogsStorage.prepareDialogUnreadCountModifying(parentDialog);
              parentDialog.unread_mentions_count = Math.max(0, parentDialog.unread_mentions_count - parentMentionDecrement);
              releaseParent();
              this.rootScope.dispatchEvent('dialog_unread', {peerId, dialog: parentDialog});
              this.dialogsStorage.setDialogToState(parentDialog);
          }
      }
      if(!threadId && channelId) {
          const threadKeyPart = peerId + '_';
          for(const threadKey in this.threadsToReplies) {
              if(threadKey.indexOf(threadKeyPart) === 0) {
                  const [peerId, mid] = this.threadsToReplies[threadKey].split('_');
                  this.rootScope.dispatchEvent('replies_updated', this.getMessageByPeer(peerId.toPeerId(), +mid));
              }
          }
      }
      const monoforumDialogs = Object.values(monoforumDialogsTouched);
      if(monoforumDialogs.length) {
          this.rootScope.dispatchEvent('monoforum_dialogs_update', {dialogs: monoforumDialogs});
      }
  }

  onUpdateReadMessagesContents(update) {
      var _a;
      const channelId = update.channel_id;
      const topMsgId = update.top_msg_id;
      const threadId = topMsgId ? this.appMessagesIdsManager.generateMessageId(topMsgId, channelId) : undefined;
      const mids = update.messages.map((id) => this.appMessagesIdsManager.generateMessageId(id, channelId));
      const peerId = channelId ? channelId.toPeerId(true) : this.findPeerIdByMids(mids);
      const isForum = this.appPeersManager.isForum(peerId);
      const isBotforum = this.appPeersManager.isBotforum(peerId);
      for(let i = 0, length = mids.length; i < length; ++i) {
          const mid = mids[i];
          let message = this.getMessageByPeer(peerId, mid);
          if(message) {
              if(message.pFlags.media_unread) {
                  // Capture the mention-unread state BEFORE clearing media_unread.
                  // `isMentionUnread` requires `pFlags.media_unread`; if we evaluated
                  // it after the delete it would always be false and the dialog's
                  // `unread_mentions_count` would never decrement. (issue #380)
                  const wasMentionUnread = !message.pFlags.out && isMentionUnread(message);
                  message = this.modifyMessage(message, (message) => {
                      delete message.pFlags.media_unread;
                  });
                  if(wasMentionUnread) {
                      this.modifyCachedMentionsAndSave({peerId, mid, threadId, addMention: false});
                      // Forum / botforum: also bring down the parent forum dialog's
                      // aggregate mention badge (mirrors the Bug-4 propagation in
                      // onUpdateReadHistory).
                      if(threadId && (isForum || isBotforum)) {
                          const parentDialog = this.getDialogOnly(peerId);
                          if(parentDialog && parentDialog.unread_mentions_count > 0) {
                              const releaseParent = this.dialogsStorage.prepareDialogUnreadCountModifying(parentDialog);
                              parentDialog.unread_mentions_count = Math.max(0, parentDialog.unread_mentions_count - 1);
                              releaseParent();
                              this.rootScope.dispatchEvent('dialog_unread', {peerId, dialog: parentDialog});
                              this.dialogsStorage.setDialogToState(parentDialog);
                          }
                      }
                  }
              }
              if((_a = message.media) === null || _a === void 0 ? void 0 : _a.ttl_seconds) {
                  message = this.modifyMessage(message, (message) => {
                      delete message.media.photo;
                      delete message.media.document;
                  });
                  this.rootScope.dispatchEvent('message_edit', {
                      message,
                      storageKey: this.getHistoryMessagesStorage(message.peerId).key,
                      peerId,
                      mid: message.mid
                  });
              }
              if(getUnreadReactions(message)) {
                  const newReactions = copy(message.reactions);
                  newReactions.recent_reactions.forEach((reaction) => {
                      delete reaction.pFlags.unread;
                  });
                  // Forum / botforum: scope the re-dispatched reaction update to its
                  // topic. Without top_msg_id it lands on the parent forum dialog
                  // (threadId undefined) and the TOPIC's unread_reactions_count never
                  // decrements — the reaction badge stays stuck. Derive the topic from
                  // the message so this works for both the local readMessages path (no
                  // top_msg_id on the update) and server-sent updates.
                  const reactionThreadId = threadId !== null && threadId !== void 0 ? threadId : ((isForum || isBotforum) ?
                      getMessageThreadId(message, {isForum, isBotforum}) :
                      undefined);
                  this.apiUpdatesManager.processLocalUpdate({
                      _: 'updateMessageReactions',
                      peer: this.appPeersManager.getOutputPeer(peerId),
                      msg_id: message.id,
                      top_msg_id: reactionThreadId ? getServerMessageId(reactionThreadId) : undefined,
                      reactions: newReactions
                  });
              }
          }
          else {
              this.fixDialogUnreadMentionsIfNoMessage({peerId, threadId});
              this.fixDialogUnreadMentionsIfNoMessage({peerId, threadId, isReaction: true});
              this.fixDialogUnreadMentionsIfNoMessage({peerId, threadId, isPollVote: true});
          }
      }
      this.rootScope.dispatchEvent('messages_media_read', {peerId, mids});
  }

  onUpdateChannelAvailableMessages(update) {
      const channelId = update.channel_id;
      const peerId = channelId.toPeerId(true);
      const history = this.getHistoryStorage(peerId).history.slice;
      const availableMinId = this.appMessagesIdsManager.generateMessageId(update.available_min_id, channelId);
      const messages = history.filter((mid) => mid <= availableMinId);
      update.messages = messages;
      this.onUpdateDeleteMessages(update);
  }

  onUpdateDeleteMessages(update) {
      var _a;
      const channelId = update.channel_id;
      let mids = update.messages.map((id) => this.appMessagesIdsManager.generateMessageId(id, channelId));
      const peerId = channelId ? channelId.toPeerId(true) : this.findPeerIdByMids(mids);
      if(!peerId) {
          return;
      }
      const ephemeralIds = [];
      mids = mids.filter((mid) => {
          const message = this.getMessageByPeer(peerId, mid);
          if(!this.isEphemeralMessage(message)) {
              return true;
          }
          ephemeralIds.push(message.ephemeral_id);
          return false;
      });
      if(ephemeralIds.length) {
          this.removeEphemeralMessages(peerId, ephemeralIds);
      }
      if(!mids.length) {
          return;
      }
      this.apiManager.clearCache('messages.getSearchCounters', (params) => {
          return this.appPeersManager.getPeerId(params.peer) === peerId;
      });
      const threadKeys = new Set(), virtual = new Map(), monoforumDialogs = [];
      for(const mid of mids) {
          const message = this.getMessageByPeer(peerId, mid);
          const threadKey = this.getThreadKey(message);
          if(!threadKey) {
              continue;
          }
          const threadId = +threadKey.split('_')[1];
          const monoforumDialog = this.monoforumDialogsStorage.getDialogByParent(peerId, threadId);
          monoforumDialog && monoforumDialogs.push(monoforumDialog);
          if((_a = this.threadsStorage[peerId]) === null || _a === void 0 ? void 0 : _a[threadId]) {
              threadKeys.add(threadKey);
              const dialog = this.dialogsStorage.getAnyDialog(peerId, threadId);
              dialog && virtual.set(threadId, dialog);
          }
      }
      const storage = this.getHistoryMessagesStorage(peerId);
      const deletedMessages = mids.map((mid) => {
          const message = this.getMessageFromStorage(storage, mid) || this.getMessageByPeer(peerId, mid);
          return message && (!message.pFlags.is_outgoing || message.error) ? {mid, message} : undefined;
      }).filter(Boolean);
      this.appUgramManager.recordMessageDeletions(peerId, deletedMessages).catch(noop);
      const historyUpdated = this.handleDeletedMessages(peerId, storage, mids);
      const threadsStorages = Array.from(threadKeys).map((threadKey) => {
          const [peerId, mid] = threadKey.split('_');
          return this.getHistoryStorage(peerId.toPeerId(), +mid);
      });
      const historyStorages = [
          this.getHistoryStorage(peerId),
          ...threadsStorages
      ];
      historyStorages.forEach((historyStorage) => {
          for(const mid of historyUpdated.msgs) {
              historyStorage.history.delete(mid);
          }
          if(historyUpdated.count && historyStorage.count) {
              historyStorage.count = Math.max(0, historyStorage.count - historyUpdated.count);
          }
      });
      this.rootScope.dispatchEvent('history_delete', {peerId, msgs: historyUpdated.msgs});
      const dialogs = [
          ...virtual.values()
      ];
      const dialog = this.getDialogOnly(peerId);
      if(dialog) {
          dialogs.unshift(dialog);
      }
      dialogs.forEach((dialog) => {
          const isTopic = isForumTopic(dialog);
          const isSaved = isSavedDialog(dialog);
          const _isDialog = isDialog(dialog);
          const affected = !!(historyUpdated.unreadMentions || historyUpdated.unread || historyUpdated.unreadReactions);
          const releaseUnreadCount = affected && this.dialogsStorage.prepareDialogUnreadCountModifying(dialog);
          if(!isSaved && historyUpdated.unread) {
              dialog.unread_count = Math.max(0, dialog.unread_count - historyUpdated.unread);
          }
          if(!isSaved && historyUpdated.unreadMentions) {
              dialog.unread_mentions_count = !dialog.unread_count ? 0 : Math.max(0, dialog.unread_mentions_count - historyUpdated.unreadMentions);
          }
          if(!isSaved && historyUpdated.unreadReactions) {
              dialog.unread_reactions_count = Math.max(0, dialog.unread_reactions_count - historyUpdated.unreadReactions);
          }
          if(affected) {
              releaseUnreadCount();
              // * refresh chat-folder membership: deleting unread messages can drop
              // * unread_count to 0, which must remove the dialog from exclude_read
              // * folders. The counter modify above does NOT touch the filter index,
              // * so without this a read-now dialog lingers in an "Unread" folder
              // * (no badge) until something else re-processes it.
              this.dialogsStorage.processDialogForFilters(dialog);
              if(!isSaved) { // ! WARNING, was `!isTopic` here
                  this.rootScope.dispatchEvent('dialog_unread', {peerId, dialog});
              }
          }
          if(historyUpdated.msgs.has(dialog.top_message)) {
              const historyStorage = this.getHistoryStorage(dialog.peerId, _isDialog ? undefined : getDialogKey(dialog));
              const slice = historyStorage.history.first;
              // If there are some temporary messages in the history, we still want to reload the dialog in case it was fully deleted (e.g. from other client)
              const hasMessages = !!slice.filter(id => !isTempId(id)).length;
              if(slice.isEnd(SliceEnd.Bottom) && hasMessages) {
                  const mid = slice[0];
                  const message = this.getMessageByPeer(peerId, mid);
                  this.setDialogTopMessage(message, dialog);
              }
              else if(isTopic) {
                  this.dialogsStorage.getForumTopicById(peerId, dialog.id);
              }
              else if(isSaved) {
                  this.dialogsStorage.getSavedDialogById(dialog.savedPeerId);
              }
              else {
                  this.reloadConversation(peerId);
              }
          }
          this.dialogsStorage.setDialogToState(dialog);
      });
      for(const {parentPeerId, peerId} of monoforumDialogs) {
          // TODO: Do not refetch if the top_message was not deleted or the new top_message is cached
          this.monoforumDialogsStorage.updateDialogsByPeerId({parentPeerId, ids: [peerId]});
      }
  }

  onUpdateChannel(update) {
      const channelId = update.channel_id;
      const peerId = channelId.toPeerId(true);
      const channel = this.appChatsManager.getChat(channelId);
      if((channel === null || channel === void 0 ? void 0 : channel._) !== 'channel') {
          return;
      }
      const needDialog = this.appChatsManager.isInChat(channelId);
      const canViewHistory = !!getPeerActiveUsernames(channel)[0] || !channel.pFlags.left;
      const historyStorage = this.historiesStorage[peerId];
      const hasHistory = historyStorage !== undefined;
      if(canViewHistory !== hasHistory) {
          delete this.historiesStorage[peerId];
          this.rootScope.dispatchEvent('history_forbidden', peerId);
          if(historyStorage) {
              MTProtoMessagePort.getInstance().invokeVoid('mirror', {
                  name: 'historyStorage',
                  key: joinDeepPath(historyStorage.key, 'delete'),
                  accountNumber: this.getAccountNumber()
              });
          }
      }
      const dialog = this.getDialogOnly(peerId);
      if(!!dialog !== needDialog) {
          if(needDialog) {
              this.reloadConversation(peerId);
          }
          else {
              this.dialogsStorage.dropDialogOnDeletion(peerId);
          }
      }
      this.rootScope.dispatchEvent('channel_update', channelId);
  }

  onUpdateChannelReload(update) {
      const peerId = update.channel_id.toPeerId(true);
      // if(this.appPeersManager.isForum(peerId)) {
      //   const cache = this.dialogsStorage.getForumTopicsCache(peerId);
      //   if(cache.topics.size) {
      //   }
      // }
      this.flushStoragesByPeerId(peerId);
      Promise.all([
          this.reloadConversation(peerId)
      ]).then(() => {
          this.rootScope.dispatchEvent('history_reload', peerId);
      });
  }

  onUpdateChannelMessageViews(update) {
      const views = update.views;
      const peerId = update.channel_id.toPeerId(true);
      const mid = this.appMessagesIdsManager.generateMessageId(update.id, update.channel_id);
      const message = this.getMessageByPeer(peerId, mid);
      if((message === null || message === void 0 ? void 0 : message.views) !== undefined && message.views < views) {
          this.modifyMessage(message, (message) => {
              message.views = views;
          });
          this.pushBatchUpdate('messages_views', this.batchUpdateViews, message.peerId + '_' + message.mid);
      }
  }

  onUpdatePinnedMessages(update) {
      var _a;
      const channelId = update._ === 'updatePinnedChannelMessages' ? update.channel_id : undefined;
      const peerId = channelId ? channelId.toPeerId(true) : this.appPeersManager.getPeerId(update.peer);
      const mids = update.messages.map((id) => this.appMessagesIdsManager.generateMessageId(id, channelId));
      const pinned = (_a = update.pFlags) === null || _a === void 0 ? void 0 : _a.pinned;
      const storage = this.getHistoryMessagesStorage(peerId);
      const missingMessages = mids.filter((mid) => !storage.has(mid));
      const getMissingPromise = missingMessages.length && Promise.resolve(this.reloadMessages(peerId, missingMessages)).catch(noop);
      callbackify(getMissingPromise, () => {
          let processMessage;
          if(pinned) {
              processMessage = (message) => {
                  message.pFlags.pinned = true;
              };
          }
          else {
              processMessage = (message) => {
                  delete message.pFlags.pinned;
              };
          }
          for(const mid of mids) {
              const message = storage.get(mid);
              this.modifyMessage(message, (message) => {
                  processMessage(message);
              }, storage);
          }
          this.resetPinnedMessagesCache(peerId, mids, pinned);
      });
  }

  onUpdateNotifySettings(update) {
      const {peer, notify_settings} = update;
      const isTopic = peer._ === 'notifyForumTopic';
      const isPeerType = peer._ === 'notifyPeer' || isTopic;
      if(!isPeerType) {
          return;
      }
      const peerId = this.appPeersManager.getPeerId(peer.peer);
      const dialog = this.dialogsStorage.getAnyDialog(peerId, isTopic ? this.appMessagesIdsManager.generateMessageId(peer.top_msg_id, peer.peer.channel_id) : undefined);
      if(!dialog) {
          return;
      }
      dialog.notify_settings = notify_settings;
      this.rootScope.dispatchEvent('dialog_notify_settings', dialog);
      this.dialogsStorage.setDialogToState(dialog);
  }

  onUpdateNewScheduledMessage(update) {
      const message = update.message;
      const peerId = this.getMessagePeer(message);
      const storage = this.scheduledMessagesStorage[peerId];
      if(!storage) {
          return;
      }
      const channelId = this.appPeersManager.isChannel(peerId) ? peerId.toChatId() : undefined;
      const mid = this.appMessagesIdsManager.generateMessageId(message.id, channelId);
      const oldMessage = this.getMessageFromStorage(storage, mid);
      this.saveMessages([message], {storage, isScheduled: true});
      const newMessage = this.getMessageFromStorage(storage, mid);
      if(oldMessage) {
          this.handleEditedMessage(oldMessage, newMessage, storage);
          this.rootScope.dispatchEvent('message_edit', {storageKey: storage.key, peerId, mid: message.mid, message});
      }
      else {
          const pendingMessage = this.checkPendingMessage(message);
          if(!pendingMessage) {
              this.rootScope.dispatchEvent('scheduled_new', message);
          }
      }
  }

  onUpdateDeleteScheduledMessages(update) {
      const channelId = update.peer.channel_id;
      const peerId = this.appPeersManager.getPeerId(update.peer);
      const storage = this.scheduledMessagesStorage[peerId];
      if(storage) {
          const mids = update.messages.map((id) => this.appMessagesIdsManager.generateMessageId(id, channelId));
          this.handleDeletedMessages(peerId, storage, mids);
          this.rootScope.dispatchEvent('scheduled_delete', {peerId, mids});
      }
  }

  onUpdateMessageExtendedMedia(update) {
      const channelId = update.peer.channel_id;
      const peerId = this.appPeersManager.getPeerId(update.peer);
      const mid = this.appMessagesIdsManager.generateMessageId(update.msg_id, channelId);
      const storage = this.getHistoryMessagesStorage(peerId);
      if(!storage.has(mid)) {
          // this.fixDialogUnreadMentionsIfNoMessage(peerId);
          return;
      }
      const message = this.getMessageFromStorage(storage, mid);
      const messageMedia = message.media;
      const b = messageMedia.extended_media;
      const isArray = Array.isArray(b);
      const before = isArray ? b : [b];
      if(before.some((extendedMedia) => (extendedMedia === null || extendedMedia === void 0 ? void 0 : extendedMedia._) === 'messageExtendedMedia')) {
          return;
      }
      messageMedia.extended_media = isArray ? update.extended_media : update.extended_media[0];
      this.onUpdateEditMessage({
          _: 'updateEditMessage',
          message,
          pts: 0,
          pts_count: 0
      });
  }

  onUpdateTranscribedAudio(update) {
      const channelId = update.peer.channel_id;
      const peerId = this.appPeersManager.getPeerId(update.peer);
      const text = update.text;
      const mid = this.appMessagesIdsManager.generateMessageId(update.msg_id, channelId);
      const key = `${peerId}_${mid}`;
      if(update.transcription_id) {
          this.transcriptionIds.set(key, update.transcription_id);
          const message = this.getMessageByPeer(peerId, mid);
          if(message) {
              message.transcription_id = update.transcription_id;
          }
      }
      const waitingPromise = this.waitingTranscriptions.get(key);
      if(!update.pFlags.pending && waitingPromise) {
          waitingPromise.resolve({
              _: 'messages.transcribedAudio',
              pFlags: {},
              text,
              transcription_id: update.transcription_id
          });
      }
      this.rootScope.dispatchEvent('message_transcribed', {peerId, mid, text, pending: update.pFlags.pending});
  }
}
