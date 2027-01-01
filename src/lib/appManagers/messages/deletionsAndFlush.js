import getServerMessageId from '@appManagers/utils/messageId/getServerMessageId';
import noop from '@helpers/noop';
import MTProtoMessagePort from '@lib/mainWorker/mainMessagePort';
import getMessageThreadId from '@appManagers/utils/messages/getMessageThreadId';
import isLegacyMessageId from '@appManagers/utils/messageId/isLegacyMessageId';
import {joinDeepPath} from '@helpers/object/setDeepProperty';
import isMentionUnread from '@appManagers/utils/messages/isMentionUnread';
import {DO_NOT_DELETE_MESSAGES, GLOBAL_HISTORY_PEER_ID, processLocalPtsUpdate} from '@appManagers/messages/shared';
import {getOfflineSafeConfig} from '@/ugram/storage/offlineOutbox';

export class MessagesDeletionsAndFlushMixin {
  doFlushHistory({peerId, justClear, revoke, threadOrSavedId, participantPeerId, monoforumThreadId, minDate, maxDate, recursion}) {
      const isSavedDialog = this.appPeersManager.isSavedDialog(peerId, threadOrSavedId);
      const processResult = (affectedHistory) => {
          processLocalPtsUpdate(this.apiUpdatesManager, affectedHistory);
          let filterMessage;
          const deletedMids = [];
          if(!affectedHistory.offset) {
              if(monoforumThreadId) {
                  filterMessage = (message) => this.appPeersManager.getPeerId(message.saved_peer_id) === monoforumThreadId;
              }
              else if(participantPeerId) {
                  filterMessage = (message) => message.fromId === participantPeerId;
              }
              else if(isSavedDialog) {
                  filterMessage = (message) => {
                      const savedPeerId = message.saved_peer_id;
                      if(savedPeerId) {
                          return this.appPeersManager.getPeerId(savedPeerId) === threadOrSavedId;
                      }
                      else {
                          return message.fromId === this.appPeersManager.peerId;
                      }
                  };
              }
              else if(this.appPeersManager.isBotforum(peerId) && threadOrSavedId) {
                  filterMessage = (message) => getMessageThreadId(message, {isBotforum: true}) === threadOrSavedId;
              }
              else if(this.appPeersManager.isForum(peerId) && threadOrSavedId) {
                  filterMessage = (message) => getMessageThreadId(message, {isForum: true}) === threadOrSavedId;
              }
          }
          if(minDate !== undefined || maxDate !== undefined) {
              const c = filterMessage;
              filterMessage = (message) => {
                  if(c && !c(message)) {
                      return false;
                  }
                  const date = message.date;
                  return (minDate === undefined || date >= minDate) &&
                      (maxDate === undefined || date <= maxDate);
              };
          }
          if(filterMessage) {
              const messagesStorage = this.getHistoryMessagesStorage(peerId);
              const ephemeralIds = [];
              for(const [mid, message] of messagesStorage) {
                  if(filterMessage(message)) {
                      if(this.isEphemeralMessage(message)) {
                          ephemeralIds.push(message.ephemeral_id);
                      }
                      else {
                          deletedMids.push(mid);
                      }
                  }
              }
              if(ephemeralIds.length) {
                  this.removeEphemeralMessages(peerId, ephemeralIds);
              }
          }
          if(deletedMids.length) {
              this.apiUpdatesManager.processLocalUpdate(peerId.isUser() ? {
                  _: 'updateDeleteMessages',
                  messages: deletedMids,
                  pts: undefined,
                  pts_count: undefined
              } : {
                  _: 'updateDeleteChannelMessages',
                  channel_id: peerId.toChatId(),
                  messages: deletedMids,
                  pts: undefined,
                  pts_count: undefined
              });
          }
          if(!affectedHistory.offset) {
              return true;
          }
          return this.doFlushHistory({
              peerId,
              justClear,
              revoke,
              threadOrSavedId,
              participantPeerId,
              monoforumThreadId,
              minDate,
              maxDate,
              recursion: true
          });
      };
      let method;
      let params;
      const options = recursion ? {overwrite: true} : undefined;
      if(monoforumThreadId) {
          method = 'messages.deleteSavedHistory';
          params = {
              parent_peer: this.appPeersManager.getInputPeerById(peerId),
              peer: this.appPeersManager.getInputPeerById(monoforumThreadId),
              max_id: 0,
              min_date: minDate,
              max_date: maxDate
          };
      }
      else if(participantPeerId) {
          method = 'channels.deleteParticipantHistory';
          params = {
              channel: this.appChatsManager.getChannelInput(peerId.toChatId()),
              participant: this.appPeersManager.getInputPeerById(participantPeerId)
          };
      }
      else if(!threadOrSavedId) {
          method = 'messages.deleteHistory';
          params = {
              just_clear: justClear,
              revoke,
              peer: this.appPeersManager.getInputPeerById(peerId),
              max_id: 0,
              min_date: minDate,
              max_date: maxDate
          };
      }
      else if(isSavedDialog) {
          method = 'messages.deleteSavedHistory';
          params = {
              peer: this.appPeersManager.getInputPeerById(threadOrSavedId),
              max_id: 0,
              min_date: minDate,
              max_date: maxDate
          };
      }
      else {
          method = 'messages.deleteTopicHistory';
          params = {
              peer: this.appPeersManager.getInputPeerById(peerId),
              top_msg_id: getServerMessageId(threadOrSavedId)
          };
      }
      return this.apiManager.invokeApiSingleProcess({
          method,
          params,
          options,
          processResult
      });
      ;
  }

  async flushHistory({peerId, justClear, revoke, threadOrSavedId, monoforumThreadId, minDate, maxDate}) {
      var _b;
      // Skip the channel-wide-clear shortcut when the caller asked for a date
      // range — channels.deleteHistory has no min_date/max_date and would
      // otherwise wipe the entire channel. Date-bounded calls fall through to
      // doFlushHistory → messages.deleteHistory below; if the server rejects
      // that for channels, the await will throw and the picker stays open.
      if(this.appPeersManager.isChannel(peerId) &&
          !threadOrSavedId &&
          !monoforumThreadId &&
          !minDate &&
          !maxDate) {
          const promise = this.getHistory({
              peerId,
              offsetId: 0,
              limit: 1
          });
          const historyResult = await promise;
          const channelId = peerId.toChatId();
          const maxId = Math.max(...[
              historyResult.history[0],
              this.getDialogOnly(peerId)?.top_message,
              this.getHistoryStorage(peerId).maxId
          ].map((mid) => (mid && getServerMessageId(mid)) || 0));
          return this.apiManager.invokeApiSingle('channels.deleteHistory', {
              channel: this.appChatsManager.getChannelInput(channelId),
              for_everyone: revoke,
              max_id: maxId
          }).then((updates) => {
              this.apiUpdatesManager.processUpdateMessage(updates);
              const ephemeralIds = [...(this.ephemeralMidsByPeerId.get(peerId)?.keys() || [])];
              if(ephemeralIds.length) {
                  this.removeEphemeralMessages(peerId, ephemeralIds);
              }
              return true;
          });
      }
      const partly = minDate !== undefined || maxDate !== undefined;
      return this.doFlushHistory({
          peerId,
          justClear,
          revoke,
          threadOrSavedId,
          monoforumThreadId,
          minDate,
          maxDate
      }).then(() => {
          if(partly) {
              return;
          }
          if(monoforumThreadId) {
              this.monoforumDialogsStorage.dropDeletedDialogs(peerId, [monoforumThreadId]);
              return;
          }
          if(!threadOrSavedId) {
              this.flushStoragesByPeerId(peerId);
          }
          if(justClear) {
              const dialog = this.getDialogOnly(peerId);
              if(dialog && !threadOrSavedId) {
                  const releaseUnreadCount = this.dialogsStorage.prepareDialogUnreadCountModifying(dialog);
                  dialog.top_message             = 0;
                  dialog.unread_count            = 0;
                  dialog.unread_mentions_count   = 0;
                  dialog.unread_reactions_count  = 0;
                  dialog.unread_poll_votes_count = 0;
                  releaseUnreadCount();
                  this.dialogsStorage.processDialogForFilters(dialog);
                  this.dialogsStorage.setDialogToState(dialog);
              }
              this.rootScope.dispatchEvent('dialog_flush', {peerId, dialog});
          }
          else {
              const key = this.getTypingKey(peerId, threadOrSavedId);
              delete this.notificationsToHandle[key];
              delete this.typings[key];
              if(!threadOrSavedId) {
                  const c = this.reloadConversationsPeers.get(peerId);
                  if(c) {
                      this.reloadConversationsPeers.delete(peerId);
                      c.promise.resolve(undefined);
                  }
              }
              this.dialogsStorage.dropDialogOnDeletion(peerId, threadOrSavedId);
          }
      });
  }

  flushStoragesByPeerId(peerId) {
      var _a;
      const ephemeralIds = [...(((_a = this.ephemeralMidsByPeerId.get(peerId)) === null || _a === void 0 ? void 0 : _a.keys()) || [])];
      if(ephemeralIds.length) {
          this.removeEphemeralMessages(peerId, ephemeralIds);
      }
      this.ephemeralCallbackTopicHints.delete(peerId);
      for(const [key, {message}] of this.pendingEphemeralMessages) {
          if(this.getEphemeralPeerId(message) === peerId) {
              this.pendingEphemeralMessages.delete(key);
          }
      }
      this.schedulePendingEphemeralMessagesTimeout();
      [
          this.historiesStorage[peerId],
          this.searchesStorage[peerId],
          this.threadsStorage[peerId]
      ].forEach((s) => {
          this.iterateHistoryStorages(s, (historyStorage) => {
              MTProtoMessagePort.getInstance().invokeVoid('mirror', {
                  name: 'historyStorage',
                  key: joinDeepPath(historyStorage.key, 'delete'),
                  accountNumber: this.getAccountNumber()
              });
          });
      });
      [
          this.historiesStorage,
          this.threadsStorage,
          this.searchesStorage,
          this.pendingAfterMsgs,
          this.pendingTopMsgs
      ].forEach((s) => {
          delete s[peerId];
      });
      for(const key in this.pinnedMessages) {
          if(+key === peerId || key.startsWith(peerId + '_')) {
              delete this.pinnedMessages[key];
          }
      }
      const needSingleMessages = this.needSingleMessages.get(peerId);
      if(needSingleMessages) {
          for(const [mid, promise] of needSingleMessages) {
              promise.resolve(this.generateEmptyMessage(mid));
          }
          needSingleMessages.clear();
      }
      [
          this.messagesStorageByPeerId,
          this.scheduledMessagesStorage
      ].forEach((s) => {
          const ss = s[peerId];
          if(!ss) {
              return;
          }
          if(ss.type === 'history') {
              ss.forEach((message, mid) => {
                  delete this.references[peerId + '_' + mid];
              });
              if(!this.appPeersManager.isChannel(peerId)) {
                  const globalStorage = this.getGlobalHistoryMessagesStorage();
                  ss.forEach((message, mid) => {
                      this.deleteMessageFromStorage(globalStorage, mid);
                  });
              }
          }
          ss.clear();
          delete s[peerId];
      });
      this.dialogsStorage.flushForumTopicsCache(peerId);
  }

  async deleteMessagesInner(channelId, mids, revoke, isRecursion, peerId) {
      var _a, _b;
      let promise;
      if(channelId && !isRecursion) {
          const channel = this.appChatsManager.getChat(channelId);
          if(!channel.pFlags.creator && !((_b = (_a = channel.admin_rights) === null || _a === void 0 ? void 0 : _a.pFlags) === null || _b === void 0 ? void 0 : _b.delete_messages)) {
              mids = mids.filter((mid) => {
                  const message = this.getMessageByPeer(channelId.toPeerId(true), mid);
                  return !!message.pFlags.out;
              });
              if(!mids.length) {
                  return;
              }
          }
      }
      const config = await getOfflineSafeConfig(this.apiManager, this.appStateManager);
      const forwardedCountMax = config.forwarded_count_max || 100;
      const overflowMids = mids.splice(forwardedCountMax, mids.length - forwardedCountMax);
      const serverMessageIds = mids.map((mid) => {
          const messageId = getServerMessageId(mid);
          // filter outgoing messages
          return this.appMessagesIdsManager.generateMessageId(messageId, channelId) === mid && messageId;
      }).filter(Boolean);
      if(!serverMessageIds.length) {
          this.apiUpdatesManager.processLocalUpdate(channelId ? {
              _: 'updateDeleteChannelMessages',
              channel_id: channelId,
              messages: mids,
              pts: undefined,
              pts_count: undefined
          } : {
              _: 'updateDeleteMessages',
              messages: mids,
              pts: undefined,
              pts_count: undefined
          });
          if(overflowMids.length) {
              return this.deleteMessagesInner(channelId, overflowMids, revoke, true, peerId);
          }
          return;
      }
      if(DO_NOT_DELETE_MESSAGES) {
          this.apiUpdatesManager.processLocalUpdate({
              _: 'updateDeleteMessages',
              messages: mids,
              pts: 0,
              pts_count: 0
          });
          return;
      }
      if(this.isOffline()) {
          if(channelId) {
              this.apiUpdatesManager.processLocalUpdate({
                  _: 'updateDeleteChannelMessages',
                  channel_id: channelId,
                  messages: mids,
                  pts: undefined,
                  pts_count: undefined
              });
          }
          else {
              this.apiUpdatesManager.processLocalUpdate({
                  _: 'updateDeleteMessages',
                  messages: mids,
                  pts: undefined,
                  pts_count: undefined
              });
          }
          if(serverMessageIds.length) {
              const targetPeerId = peerId !== undefined ? peerId : (channelId ? channelId.toPeerId(true) : 0);
              await this.getOfflineOutbox().enqueue({
                  kind: 'delete_messages',
                  peerId: targetPeerId,
                  payload: {
                      peerId: targetPeerId,
                      channelId,
                      mids: [...mids],
                      serverMessageIds,
                      revoke: !!revoke
                  }
              });
          }
          if(overflowMids.length) {
              return this.deleteMessagesInner(channelId, overflowMids, revoke, true, peerId);
          }
          return;
      }
      if(channelId) {
          promise = this.apiManager.invokeApi('channels.deleteMessages', {
              channel: this.appChatsManager.getChannelInput(channelId),
              id: serverMessageIds
          }).then((affectedMessages) => {
              this.apiUpdatesManager.processLocalUpdate({
                  _: 'updateDeleteChannelMessages',
                  channel_id: channelId,
                  messages: mids,
                  pts: affectedMessages.pts,
                  pts_count: affectedMessages.pts_count
              });
          });
      }
      else {
          promise = this.apiManager.invokeApi('messages.deleteMessages', {
              revoke,
              id: serverMessageIds
          }).then((affectedMessages) => {
              this.apiUpdatesManager.processLocalUpdate({
                  _: 'updateDeleteMessages',
                  messages: mids,
                  pts: affectedMessages.pts,
                  pts_count: affectedMessages.pts_count
              });
          });
      }
      const promises = [promise];
      if(overflowMids.length) {
          promises.push(this.deleteMessagesInner(channelId, overflowMids, revoke, true, peerId));
      }
      return Promise.all(promises).then(noop);
  }

  async replayOfflineDeleteMessages(item) {
      const {channelId, mids = [], serverMessageIds = [], revoke} = item.payload;
      if(!serverMessageIds.length) {
          return;
      }
      if(channelId) {
          const affectedMessages = await this.apiManager.invokeApi('channels.deleteMessages', {
              channel: this.appChatsManager.getChannelInput(channelId),
              id: serverMessageIds
          });
          this.apiUpdatesManager.processLocalUpdate({
              _: 'updateDeleteChannelMessages',
              channel_id: channelId,
              messages: mids,
              pts: affectedMessages?.pts,
              pts_count: affectedMessages?.pts_count
          });
      }
      else {
          const affectedMessages = await this.apiManager.invokeApi('messages.deleteMessages', {
              revoke,
              id: serverMessageIds
          });
          this.apiUpdatesManager.processLocalUpdate({
              _: 'updateDeleteMessages',
              messages: mids,
              pts: affectedMessages?.pts,
              pts_count: affectedMessages?.pts_count
          });
      }
  }

  removeLocalPendingMessage(peerId, mid, randomId) {
      if(randomId !== undefined && this.pendingByRandomId[randomId]) {
          this.cancelPendingMessage(randomId);
          return;
      }
      const historyStorage = this.getHistoryStorage(peerId);
      historyStorage.history.delete(mid);
      const storage = this.getHistoryMessagesStorage(peerId);
      const channelId = this.appPeersManager.isChannel(peerId) ? peerId.toChatId() : undefined;
      this.apiUpdatesManager.processLocalUpdate(channelId ? {
          _: 'updateDeleteChannelMessages',
          channel_id: channelId,
          messages: [mid],
          pts: undefined,
          pts_count: undefined
      } : {
          _: 'updateDeleteMessages',
          messages: [mid],
          pts: undefined,
          pts_count: undefined
      });
      this.deleteMessageFromStorage(storage, mid);
      this.deletePendingTopMsg(peerId, mid);
  }

  deleteMessages(peerId, mids, revoke) {
      const ephemeralMids = [];
      const pendingOfflinePromises = [];
      mids = mids.filter((mid) => {
          if(this.isEphemeralMessageId(mid) ||
              this.isEphemeralMessage(this.getMessageByPeer(peerId, mid))) {
              ephemeralMids.push(mid);
              return false;
          }
          const pendingOp = this.offlineOutbox?.findPendingSend(peerId, mid);
          if(pendingOp) {
              const message = this.getMessageByPeer(peerId, mid);
              const randomId = message?.random_id ?? pendingOp.randomId;
              pendingOfflinePromises.push(this.getOfflineOutbox().cancelPendingSend(peerId, mid));
              this.removeLocalPendingMessage(peerId, mid, randomId);
              return false;
          }
          const message = this.getMessageByPeer(peerId, mid);
          const channelId = this.appPeersManager.isChannel(peerId) ? peerId.toChatId() : undefined;
          const serverMid = getServerMessageId(mid);
          const isUnsentLocalMid = this.appMessagesIdsManager.generateMessageId(serverMid, channelId) !== mid;
          if(message && (message.error || isUnsentLocalMid)) {
              this.removeLocalPendingMessage(peerId, mid, message.random_id);
              return false;
          }
          return true;
      });
      const promises = [
          ...pendingOfflinePromises,
          ...ephemeralMids.map((mid) => this.deleteEphemeralMessage(peerId, mid))
      ];
      if(mids.length) {
          const channelId = this.appPeersManager.isChannel(peerId) ? peerId.toChatId() : undefined;
          const splitted = this.appMessagesIdsManager.splitMessageIdsByChannels(mids, channelId);
          promises.push(...splitted.map(([splitChannelId, {mids: splitMids}]) => {
              return this.deleteMessagesInner(splitChannelId, splitMids, revoke, false, peerId);
          }));
      }
      return Promise.all(promises).then(noop);
  }

  canDeleteMessage(message) {
      return this.isEphemeralMessage(message) || message && (message.peerId.isUser() ||
          message.pFlags.out ||
          this.appChatsManager.getChat(message.peerId.toChatId())._ === 'chat' ||
          this.appChatsManager.hasRights(message.peerId.toChatId(), 'delete_messages')) && (!message.pFlags.is_outgoing || !!message.error || this.hasOfflineOutboxPendingSend?.(message.peerId, message.mid));
  }

  canRevokeMessages(peerId) {
      if(peerId === this.rootScope.myId)
          return false;
      if(peerId.isUser())
          return !this.appPeersManager.isBot(peerId);
      return this.appChatsManager.hasRights(peerId.toChatId(), 'delete_messages');
  }

  handleDeletedMessages(peerId, storage, messages) {
      // type T = {savedPeerId?: number};
      const history = {
          count: 0,
          unread: 0,
          unreadMentions: 0,
          unreadReactions: 0,
          msgs: new Set()
      };
      const shouldClearContexts = storage.type === 'history';
      for(const mid of messages) {
          const message = this.getMessageFromStorage(storage, mid);
          if(!message) {
              this.fixDialogUnreadMentionsIfNoMessage({peerId});
              this.fixDialogUnreadMentionsIfNoMessage({peerId, isReaction: true});
              this.fixDialogUnreadMentionsIfNoMessage({peerId, isPollVote: true});
              continue;
          }
          this.handleReleasingMessage(message, storage);
          {
              const deletedPeerId = peerId.isAnyChat() && isLegacyMessageId(mid) ? GLOBAL_HISTORY_PEER_ID : peerId;
              this.deletedMessages.add(`${deletedPeerId}_${message.mid}`);
          }
          if(message.pFlags.pinned) {
              this.resetPinnedMessagesCache(peerId, [mid], false);
          }
          this.updateMessageRepliesIfNeeded(message, false);
          if(!message.pFlags.out && !message.pFlags.is_outgoing && message.pFlags.unread) {
              ++history.unread;
              this.rootScope.dispatchEvent('notification_cancel', `msg_${this.getAccountNumber()}_${peerId}_${mid}`);
              if(isMentionUnread(message)) {
                  ++history.unreadMentions;
                  this.modifyCachedMentions({peerId, mid, add: false});
              }
          }
          // const details: T = {};
          // const savedPeerId = (message as Message.message).saved_peer_id;
          // if(savedPeerId) {
          //   details.savedPeerId = this.appPeersManager.getPeerId(savedPeerId);
          // }
          ++history.count;
          history.msgs.add(mid /* , details */);
          const groupedId = message.grouped_id;
          if(groupedId) {
              const groupedStorage = this.groupedMessagesStorage[groupedId];
              if(groupedStorage) {
                  this.deleteMessageFromStorage(groupedStorage, mid);
                  if(!history.grouped)
                      history.grouped = {};
                  (history.grouped[groupedId] || (history.grouped[groupedId] = new Set())).add(mid);
                  if(!groupedStorage.size) {
                      delete history.grouped;
                      delete this.groupedMessagesStorage[groupedId];
                  }
              }
          }
          if(shouldClearContexts) {
              this.updateMessageContextForDeletion(message, true);
              // * it should have a better place :(
              const reactions = message.reactions;
              if(reactions && reactions.pFlags.reactions_as_tags) {
                  this.appReactionsManager.processMessageReactionsChanges({
                      message: message,
                      changedResults: [],
                      removedResults: reactions.results
                  });
              }
              const recentReactions = reactions === null || reactions === void 0 ? void 0 : reactions.recent_reactions;
              if(message.pFlags.out && (recentReactions === null || recentReactions === void 0 ? void 0 : recentReactions.some((reaction) => reaction.pFlags.unread))) {
                  ++history.unreadReactions;
                  this.modifyCachedMentions({
                      peerId,
                      mid,
                      add: false,
                      isReaction: true
                  });
              }
              this.appTranslationsManager.resetMessageTranslations(message.peerId, message.mid);
          }
          this.deleteMessageFromStorage(storage, mid);
      }
      if(history.grouped) {
          for(const groupedId in history.grouped) {
              this.dispatchGroupedEdit(groupedId, storage, [...history.grouped[groupedId]]);
              /* const mids = this.getMidsByAlbum(groupId);
              if(mids.length) {
                const mid = Math.max(...mids);
                rootScope.$broadcast('message_edit', {peerId, mid, justMedia: false});
              } */
          }
      }
      return history;
  }
}
