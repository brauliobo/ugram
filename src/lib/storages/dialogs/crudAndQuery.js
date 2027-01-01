import callbackify from '@helpers/callbackify';
import {SliceEnd} from '@helpers/slicedArray';
import {FOLDER_ID_ALL, FOLDER_ID_ARCHIVE, REAL_FOLDERS, TEST_NO_SAVED} from '@appManagers/constants';
import forEachReverse from '@helpers/array/forEachReverse';
import indexOfAndSplice from '@helpers/array/indexOfAndSplice';
import safeReplaceObject from '@helpers/object/safeReplaceObject';
import getServerMessageId from '@appManagers/utils/messageId/getServerMessageId';
import assumeType from '@helpers/assumeType';
import makeError from '@helpers/makeError';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import {isDialog, isSavedDialog, isForumTopic} from '@appManagers/utils/dialogs/isDialog';
import getDialogKey from '@appManagers/utils/dialogs/getDialogKey';
import getDialogThreadId from '@appManagers/utils/dialogs/getDialogThreadId';
import {extractPinnedOrderFromDialogs} from '@appManagers/utils/dialogs/getDialogPinnedIndex';
import {FilterType, GLOBAL_FOLDER_ID} from '@lib/storages/dialogs/shared';
import {isOfflineError} from '@lib/mtproto/offlineError';

export const crudAndQueryMethods = {
  indexMyDialog() {
    const peerId = this.appUsersManager.getSelf().id.toPeerId(false);
    const dialog = this.getDialogOnly(peerId);
    if(dialog) {
      const peerText = this.appPeersManager.getPeerSearchText(peerId);
      this.dialogsIndex.indexObject(peerId, peerText);
    }
  },

  setDialogsFromState(dialogs) {
    this.isSettingDialogsFromState = true;
    try {
      for(let i = 0, length = dialogs.length; i < length; ++i) {
        const dialog = dialogs[i];
        if(!dialog) {
          continue;
        }
        dialog.top_message = getServerMessageId(dialog.top_message); // * fix outgoing message to avoid copying dialog
        if(dialog.topMessage) {
          this.appMessagesManager.saveMessages([dialog.topMessage]);
        }
        for(const key in dialog) {
          if(key.startsWith('index_')) {
            delete dialog[key];
          }
        }
        this.saveDialog({
          dialog,
          ignoreOffsetDate: true
        });
        const message = this.appMessagesManager.getMessageByPeer(dialog.peerId, dialog.top_message);
        if(!message && !this.apiManager?.isOffline?.()) {
          this.appMessagesManager.reloadConversation(dialog.peerId);
        }
      }
    } finally {
      this.isSettingDialogsFromState = false;
    }
  },

  pushDialog({dialog, offsetDate, ignoreOffsetDate, saveGlobalOffset}) {
    const _isDialog = isDialog(dialog);
    const {peerId} = dialog;
    const key = getDialogKey(dialog);
    if(_isDialog) {
      this.dialogs[key] = dialog;
    } else if(isForumTopic(dialog)) {
      const forumTopics = this.getForumTopicsCache(peerId);
      forumTopics.topics.set(key, dialog);
      this.mirrorDialogList('topics', `${peerId}_${key}`, dialog);
      this.persistForumTopicsToLocalCache?.(peerId, [dialog]);
    } else if(isSavedDialog(dialog)) {
      this.savedDialogs[key] = dialog;
      this.mirrorDialogList('saved', '' + key, dialog);
    }
    offsetDate ?? (offsetDate = this.getDialogOffsetDate(dialog));
    this.processDialogForFilters(dialog);
    // ! a topic's offset date would come from the FORUM's history (topics have no history of their
    // ! own here), which has nothing to do with the topic list's own ordering — forum topics are
    // ! paginated by the last topic's offsets instead, so no global offset date is kept for them
    if(offsetDate && !dialog.pFlags.pinned && !isForumTopic(dialog)) {
      if(_isDialog && saveGlobalOffset) {
        const savedGlobalOffsetDate = this.dialogsOffsetDate[GLOBAL_FOLDER_ID];
        if(!savedGlobalOffsetDate || offsetDate < savedGlobalOffsetDate) {
          this.setDialogOffsetDate(GLOBAL_FOLDER_ID, offsetDate);
        }
      }
      const folderId = this.getDialogFilterId(dialog);
      const savedOffsetDate = this.dialogsOffsetDate[folderId];
      if(!savedOffsetDate || offsetDate < savedOffsetDate) {
        if(!ignoreOffsetDate && !this.isDialogsLoaded(folderId)) {
          this.dropDialog(peerId, getDialogThreadId(dialog), true);
          return;
        }
        this.setDialogOffsetDate(folderId, offsetDate);
      }
    }
    this.setDialogToState(dialog);
  },

  dropDialogFromFolders(peerId, topicOrSavedId, keepLocal) {
    const foundDialog = this.getDialog(peerId, undefined, topicOrSavedId, false);
    const [dialog] = foundDialog;
    if(dialog) {
      const filterId = this.getDialogFilterId(dialog);
      const wasPinned = indexOfAndSplice(this.getPinnedOrders(filterId), getDialogKey(dialog)) !== undefined;
      this.processDialogForFilters(dialog, true);
      if(!keepLocal) {
        if(isForumTopic(dialog)) {
          const cache = this.getForumTopicsCache(peerId);
          cache.index.indexObject(topicOrSavedId, '');
        } else if(!isSavedDialog(dialog)) {
          this.dialogsIndex.indexObject(peerId, '');
        }
      }
      if(wasPinned) {
        this.savePinnedOrders();
      }
    }
    return foundDialog;
  },

  dropDialog(peerId, topicOrSavedId, keepLocal) {
    const dialog = this.getAnyDialog(peerId, topicOrSavedId);
    const foundDialog = this.dropDialogFromFolders(peerId, topicOrSavedId, keepLocal);
    if(dialog) {
      if(!keepLocal) {
        if(isForumTopic(dialog)) {
          this.getForumTopicsCache(peerId).topics.delete(topicOrSavedId);
          this.mirrorDialogList('topics', `${peerId}_${topicOrSavedId}`, undefined);
        } else if(isSavedDialog(dialog)) {
          delete this.savedDialogs[topicOrSavedId];
          this.mirrorDialogList('saved', '' + topicOrSavedId, undefined);
        } else {
          delete this.dialogs[peerId];
          this.mirrorDroppedDialog(peerId);
        }
      }
      this.clearDialogFromState(dialog, keepLocal);
    }
    return foundDialog;
  },

  dropDialogWithEvent(peerId, topicOrSavedId) {
    const dropped = this.dropDialog(peerId, topicOrSavedId);
    if(dropped.length) {
      this.rootScope.dispatchEvent('dialog_drop', dropped[0]);
    }
    return dropped;
  },

  /**
   * leaving chat, leaving channel, deleting private dialog
   */
  dropDialogOnDeletion(peerId, topicOrSavedId) {
    this.dropDialogWithEvent(peerId, topicOrSavedId);
    // * drop 'you joined this channel' service message
    if(this.appPeersManager.isBroadcast(peerId)) {
      const historyStorage = this.appMessagesManager.getHistoryStorage(peerId);
      const mid = historyStorage?.channelJoinedMid;
      if(mid) {
        historyStorage.channelJoinedMid = undefined;
        this.apiUpdatesManager.processLocalUpdate({
          _: 'updateDeleteChannelMessages',
          channel_id: peerId.toChatId(),
          messages: [mid],
          pts: undefined,
          pts_count: undefined
        });
      }
    }
    this.rootScope.dispatchEvent('peer_deleted', peerId);
  },

  applyDialogs(result, peerId) {
    const isForum = result._ === 'messages.forumTopics';
    const isSaved = result._ === 'messages.savedDialogs';
    const isDialogResult = !isForum && !isSaved;
    const items = isForum ? result.topics : result.dialogs;
    if(isForum) {
      this.processTopics(peerId, result);
    } else if(isDialogResult) {
      this.filterDialogsForStorage(result.dialogs);
    }
    this.appMessagesManager.saveApiResult(result);
    const updatedDialogs = new Map();
    const getUpdateCache = (peerId) => {
      let cache = updatedDialogs.get(peerId);
      if(!cache) {
        updatedDialogs.set(peerId, cache = {});
      }
      return cache;
    };
    items.forEach((dialog) => {
      assumeType(dialog);
      const peerId = this.getDialogPeerId(dialog);
      let topMid = dialog.top_message;
      const {pendingTopMsgs} = this.appMessagesManager;
      let pendingTopMsgKey, dialogKey;
      if(isDialogResult) {
        pendingTopMsgKey = peerId;
      } else if(isForum) {
        dialogKey = this.appMessagesIdsManager.generateMessageId(dialog.id, this.getDialogPeerId(dialog).toChatId());
        pendingTopMsgKey = `${peerId}_${dialogKey}`;
      } else {
        dialogKey = getPeerId(dialog.peer);
        pendingTopMsgKey = `${peerId}_${dialogKey}`;
      }
      const topPendingMid = pendingTopMsgs[pendingTopMsgKey];
      if(topPendingMid) {
        const topPendingMessage = this.appMessagesManager.getMessageByPeer(peerId, topPendingMid);
        const topMessage = this.appMessagesManager.getMessageByPeer(peerId, topMid);
        if(!topMid || (topPendingMessage && (!topMessage || topPendingMessage?.date > topMessage?.date))) {
          dialog.top_message = topMid = topPendingMid;
          this.appMessagesManager.getHistoryStorage(peerId, dialogKey)._maxId = topPendingMid;
        }
      }
      if(topMid || dialog.draft?._ === 'draftMessage') {
        if(this.saveDialog({dialog})) {
          const cache = getUpdateCache(peerId);
          if(isForum) {
            (cache.topics ?? (cache.topics = new Map())).set(dialog.id, dialog);
          } else if(isSaved) {
            (cache.saved ?? (cache.saved = new Map())).set(dialog.savedPeerId, dialog);
          } else {
            cache.dialog = dialog;
          }
        }
      } else {
        this.dropDialogWithEvent(peerId, dialogKey);
      }
      const key = this.appMessagesManager.getUpdateAfterReloadKey(peerId, dialogKey);
      const updates = this.appMessagesManager.newUpdatesAfterReloadToHandle[key];
      if(updates !== undefined) {
        const slicedUpdates = [...updates]; // ! have to clone set, otherwise will have infinite loop if element is inserted again
        for(const update of slicedUpdates) {
          updates.delete(update);
          this.apiUpdatesManager.saveUpdate(update);
        }
        if(!updates.size) {
          delete this.appMessagesManager.newUpdatesAfterReloadToHandle[key];
        }
      }
    });
    if(isForum) {
      const persistedTopics = [];
      for(const cache of updatedDialogs.values()) {
        if(cache.topics) {
          for(const topic of cache.topics.values()) {
            persistedTopics.push(topic);
          }
        }
      }
      if(persistedTopics.length) {
        this.persistForumTopicsToLocalCache?.(peerId, persistedTopics);
      }
    }
    if(updatedDialogs.size) {
      this.flushMirroredDialogs();
      this.rootScope.dispatchEvent('dialogs_multiupdate', updatedDialogs);
    }
  },

  filterDialogsForStorage(dialogs, onPinnedOrder, folderId = FOLDER_ID_ALL) {
    if(onPinnedOrder) {
      onPinnedOrder(extractPinnedOrderFromDialogs(dialogs, {
        folderId,
        getPeerId: (peer) => this.appPeersManager.getPeerId(peer)
      }));
    }
    // Save pseudo-dialog settings before processing any linked dialog. The server does not
    // guarantee their relative order, while callers iterate the remaining dialogs in reverse.
    forEachReverse(dialogs, (dialog, idx, arr) => {
      if(dialog._ === 'dialogCommunity') {
        this.saveDialog({dialog});
        arr.splice(idx, 1);
      } else if(dialog._ === 'dialogFolder') {
        // ! fix 'dialogFolder', maybe there is better way to do it, this only can happen by 'messages.getPinnedDialogs' by folder_id: 0
        arr.splice(idx, 1);
      }
    });
    return dialogs;
  },

  applyLocalForumTopics(peerId, topics) {
    // NB: `peerId` MUST be passed through — `processTopics` reads `peerId.isAnyChat()` and re-encodes
    // every topic id against the forum's channel; without it the whole apply throws (swallowed by the
    // update dispatcher) and the topic is silently lost. Also: NO `pts` field — a `pts` present here
    // makes `processTopics` call `addChannelState(pts)`, which throws on `pts: 0`.
    this.dialogsStorage.applyDialogs({
      _: 'messages.forumTopics',
      topics: topics,
      count: 0,
      chats: [],
      messages: [],
      pFlags: {},
      users: []
    }, peerId);
  },

  // ! do not use draft here, empty dialogs with drafts are excluded from .getDialogs response
  getDialogOffsetDate(dialog) {
    const message = this.getDialogMessageForState(dialog);
    return message?.date || 0;
  },

  setDialogOffsetDate(folderId, offsetDate) {
    this.log('setting offset date', folderId, offsetDate);
    return this.dialogsOffsetDate[folderId] = offsetDate;
  },

  canSaveDialog(peerId, dialog) {
    if(peerId.isAnyChat()) {
      const chat = this.appChatsManager.getChat(peerId.toChatId());
      // ! chatForbidden stays for chat where you're kicked
      if(chat._ === 'channelForbidden' || chat.pFlags.left) {
        return false;
      }
    } else if(this.appUsersManager.isDeleted(peerId.toUserId()) && !getServerMessageId(dialog.top_message)) {
      return false;
    }
    return true;
  },

  getDialogPeerId(dialog) {
    const {peerId} = dialog;
    if(peerId) {
      return peerId;
    }
    if(isSavedDialog(dialog)) {
      return this.appPeersManager.peerId;
    }
    return this.appPeersManager.getPeerId(dialog.peer);
  },

  /**
   * Won't save migrated from peer, forbidden peers, left and kicked
   */
  saveDialog({dialog, ignoreOffsetDate, saveGlobalOffset}) {
    if(dialog._ === 'dialogCommunity') {
      this.appNotificationsManager.savePeerSettings({
        communityId: dialog.community_id,
        settings: dialog.notify_settings
      });
      this.appCommunitiesManager?.saveCommunityDialog(dialog);
      return false;
    }
    const isTopic = isForumTopic(dialog);
    const isSaved = isSavedDialog(dialog);
    const _isDialog = isDialog(dialog);
    const peerId = this.getDialogPeerId(dialog);
    const channelId = this.appPeersManager.isChannel(peerId) ? peerId.toChatId() : undefined;
    const savedPeerId = isSaved ? getPeerId(dialog.peer) : undefined;
    const topicId = isTopic ?
      dialog.id = this.appMessagesIdsManager.generateMessageId(dialog.id, channelId) :
      (isSaved ? savedPeerId : undefined);
    // * the server stamps 'folder_id' on every dialog that lives outside the main folder, in
    // * folder-scoped answers too, so its absence always means the main folder
    const folderId = _isDialog ? (dialog.folder_id ?? FOLDER_ID_ALL) : undefined;
    if(!peerId) {
      this.log.error('saveConversation no peerId???', dialog, folderId);
      return false;
    }
    if(_isDialog && !channelId && peerId.isAnyChat()) {
      const chat = this.appChatsManager.getChat(peerId.toChatId());
      if(chat && chat.migrated_to && chat.pFlags.deactivated) {
        const migratedToPeer = this.appPeersManager.getPeerId(chat.migrated_to);
        this.appMessagesManager.migratedFromTo[peerId] = migratedToPeer;
        this.appMessagesManager.migratedToFrom[migratedToPeer] = peerId;
        dialog.migratedTo = migratedToPeer;
      }
    }
    if(_isDialog && !this.canSaveDialog(peerId, dialog)) {
      return false;
    }
    if(isTopic) {
      const cache = this.getForumTopicsCache(peerId);
      cache.index.indexObject(topicId, dialog.title);
    } else if(_isDialog && !dialog.migratedTo) {
      const peerText = this.appPeersManager.getPeerSearchText(peerId);
      this.dialogsIndex.indexObject(peerId, peerText);
    }
    const wasDialogBefore = this.getAnyDialog(peerId, topicId);
    let mid = this.appMessagesIdsManager.generateMessageId(dialog.top_message, channelId);
    // preserve outgoing message
    const wasTopMessage = wasDialogBefore?.top_message && this.appMessagesManager.getMessageByPeer(peerId, wasDialogBefore.top_message);
    if(wasTopMessage?.pFlags?.is_outgoing && wasDialogBefore.top_message >= mid) {
      mid = wasDialogBefore.top_message;
    }
    const message = this.appMessagesManager.getMessageByPeer(peerId, mid);
    dialog.top_message = mid;
    if(!isSaved) {
      dialog.read_inbox_max_id = this.appMessagesIdsManager.generateMessageId(
        wasDialogBefore && !dialog.read_inbox_max_id ? wasDialogBefore.read_inbox_max_id : dialog.read_inbox_max_id,
        channelId
      );
      dialog.read_outbox_max_id = this.appMessagesIdsManager.generateMessageId(
        wasDialogBefore && !dialog.read_outbox_max_id ? wasDialogBefore.read_outbox_max_id : dialog.read_outbox_max_id,
        channelId
      );
      // Stale-snapshot guard: if local read state has advanced past what the
      // server snapshot reports (e.g. user just read messages locally and a
      // delayed reloadConversation result lands afterwards), preserve the
      // local read cursor and unread counts.
      if(wasDialogBefore) {
        const wasReadInbox = wasDialogBefore.read_inbox_max_id;
        const wasReadOutbox = wasDialogBefore.read_outbox_max_id;
        const wasUnread = wasDialogBefore.unread_count;
        const wasUnreadMentions = wasDialogBefore.unread_mentions_count;
        const wasUnreadReactions = wasDialogBefore.unread_reactions_count;
        const wasUnreadPollVotes = wasDialogBefore.unread_poll_votes_count;
        if(wasReadInbox > dialog.read_inbox_max_id) {
          dialog.read_inbox_max_id = wasReadInbox;
          if(typeof wasUnread === 'number') {
            dialog.unread_count = Math.min(dialog.unread_count, wasUnread);
          }
          if(typeof wasUnreadMentions === 'number') {
            dialog.unread_mentions_count = Math.min(dialog.unread_mentions_count, wasUnreadMentions);
          }
          if(typeof wasUnreadReactions === 'number') {
            dialog.unread_reactions_count = Math.min(dialog.unread_reactions_count, wasUnreadReactions);
          }
          if(typeof wasUnreadPollVotes === 'number') {
            dialog.unread_poll_votes_count = Math.min(dialog.unread_poll_votes_count, wasUnreadPollVotes);
          }
        }
        if(wasReadOutbox > dialog.read_outbox_max_id) {
          dialog.read_outbox_max_id = wasReadOutbox;
        }
      }
    }
    if(_isDialog && dialog.folder_id === undefined) {
      if(dialog._ === 'dialog') {
        dialog.folder_id = folderId;
      }
    }
    // * a dialog can only be pinned in the folder it lives in. When the move is learned from a
    // * dialogs answer instead of 'updateFolderPeers' (offline while it happened, another device),
    // * nothing drops the peer from the old folder's order — and the order is persisted, so the
    // * dead entry silently eats a slot of that folder's pin limit forever
    if(_isDialog && wasDialogBefore) {
      const wasFolderId = wasDialogBefore.folder_id ?? FOLDER_ID_ALL;
      if(wasFolderId !== folderId && indexOfAndSplice(this.getPinnedOrders(wasFolderId), peerId) !== undefined) {
        this.savePinnedOrders();
      }
    }
    if(!isSaved) {
      dialog.draft = this.appDraftsManager.saveDraft({
        peerId,
        threadId: topicId,
        draft: dialog.draft
      });
    } else {
      dialog.savedPeerId = savedPeerId;
    }
    dialog.peerId = peerId;
    // * Because we saved message without dialog present
    if(!isSaved && message && message.pFlags.is_outgoing) {
      const isOut = message.pFlags.out;
      const maxId = dialog[isOut ? 'read_outbox_max_id' : 'read_inbox_max_id'];
      const wasUnread = !!message.pFlags.unread;
      if(mid > maxId) {
        message.pFlags.unread = true;
        if(!dialog.unread_count && !isOut) {
          ++dialog.unread_count;
        }
      } else {
        delete message.pFlags.unread;
      }
      if(wasUnread !== !!message.pFlags.unread && typeof this.appMessagesManager.setMessageToStorage === 'function' && typeof this.appMessagesManager.getHistoryMessagesStorage === 'function') {
        this.appMessagesManager.setMessageToStorage(this.appMessagesManager.getHistoryMessagesStorage(peerId), message);
      }
    }
    const historyStorage = this.appMessagesManager.getHistoryStorage(peerId, topicId);
    const slice = historyStorage.history.slice;
    if(mid) {
      if(!slice.length || !slice.isEnd(SliceEnd.Bottom)) {
        historyStorage.history.unshift(mid);
        historyStorage.count || (historyStorage.count = historyStorage.history.length);
        if(this.appMessagesManager.mergeReplyKeyboard(historyStorage, message)) {
          this.rootScope.dispatchEvent('history_reply_markup', {peerId});
        }
        if(historyStorage.originalInsertSlice) {
          this.appMessagesManager.insertChannelJoinedService(peerId, historyStorage, historyStorage.history.slice);
        }
      } else if(_isDialog && !wasDialogBefore) {
        this.appMessagesManager.insertChannelJoinedService(peerId, historyStorage);
      }
    }
    // * if set channel joined message
    if(_isDialog && dialog.top_message < historyStorage.history.first[0]) {
      mid = dialog.top_message = historyStorage.history.first[0];
      dialog.topMessage = this.appMessagesManager.getMessageByPeer(peerId, dialog.top_message);
    }
    historyStorage._maxId = mid;
    if(!isSaved) {
      historyStorage.readMaxId = dialog.read_inbox_max_id;
      historyStorage.readOutboxMaxId = dialog.read_outbox_max_id;
      this.appNotificationsManager.savePeerSettings({
        peerId,
        threadId: isTopic ? dialog.id : undefined,
        settings: dialog.notify_settings
      });
    }
    if(_isDialog && channelId && dialog.pts) {
      this.apiUpdatesManager.addChannelState(channelId, dialog.pts);
    }
    this.generateIndexForDialog(dialog);
    if(wasDialogBefore) {
      // fix unread count
      const releaseUnreadCount = this.dialogsStorage.prepareDialogUnreadCountModifying(wasDialogBefore);
      safeReplaceObject(wasDialogBefore, dialog);
      releaseUnreadCount();
    }
    this.pushDialog({
      dialog,
      ignoreOffsetDate,
      saveGlobalOffset
    });
    if(isTopic) {
      this.processTopicUpdate(dialog, wasDialogBefore);
    }
    return true;
  },

  processTopicUpdate(topic, oldTopic) {
    if(!oldTopic) {
      return;
    }
    const {peerId, id: threadId} = topic;
    const isIconChanged = topic.icon_emoji_id !== oldTopic.icon_emoji_id;
    const isTitleChanged = topic.title !== oldTopic.title;
    const isChanged = isIconChanged || isTitleChanged;
    if(isTitleChanged) {
      this.getForumTopicsCache(peerId)?.index?.indexObject(threadId, topic.title);
    }
    this.mirrorDialogList('topics', `${peerId}_${threadId}`, topic);
    this.flushMirroredDialogLists();
    if(isIconChanged) {
      this.rootScope.dispatchEvent('avatar_update', {peerId, threadId});
    }
    if(isChanged) {
      this.rootScope.dispatchEvent('peer_title_edit', {peerId, threadId});
    }
  },

  prepareFolderForFilter(filterId) {
    if(this.isVirtualFilter(filterId) || REAL_FOLDERS.has(filterId)) {
      return;
    }
    if(this.apiManager?.isOffline?.()) {
      return;
    }
    const promises = [];
    const fillContactsResult = this.appUsersManager.fillContacts();
    if(!fillContactsResult.cached) {
      promises.push(fillContactsResult.promise);
    }
    const reloadMissingDialogsPromise = this.filtersStorage.reloadMissingPeerIds(filterId);
    if(reloadMissingDialogsPromise) {
      promises.push(reloadMissingDialogsPromise);
    }
    return promises.length ? Promise.all(promises) : undefined;
  },

  getOffsetByIndex(dialogs, offsetIndex, indexKey) {
    let offset = 0;
    if(offsetIndex > 0) {
      for(const length = dialogs.length; offset < length; ++offset) {
        if(offsetIndex > this.getDialogIndex(dialogs[offset], indexKey)) {
          break;
        }
      }
    }
    return offset;
  },

  list({folderId, query, cursor, limit, unreadOnly, cachedOnly, skipMigrated, keepPeerIds} = {}) {
    const filterId = folderId ?? FOLDER_ID_ALL;
    if(unreadOnly) {
      return this.getUnreadDialogs({filterId, offsetIndex: cursor, limit, skipMigrated, keepPeerIds});
    }
    if(cachedOnly && !query && cursor === undefined && limit === undefined) {
      const all = folderId === undefined;
      const dialogs = all ? this.getCachedDialogs(!!skipMigrated) : this.getFolderDialogs(folderId, skipMigrated);
      return {dialogs, count: dialogs.length, isTopEnd: true, isEnd: all || this.isDialogsLoaded(folderId)};
    }
    if(query && filterId === FOLDER_ID_ARCHIVE && !cachedOnly && !cursor) {
      return this.searchFolderDialogs(query, filterId, limit);
    }
    const page = this.getDialogs({query, offsetIndex: cursor, limit, filterId, skipMigrated, forceLocal: cachedOnly});
    if(filterId === FOLDER_ID_ALL && !query && !cursor && !cachedOnly) {
      return callbackify(page, (result) => {
        void this.appMessagesManager.fillConversations();
        return result;
      });
    }
    return page;
  },

  getDialogs(options) {
    const {
      query = '',
      offsetIndex,
      limit = 20,
      filterId = FOLDER_ID_ALL,
      filterType = this.getFilterType(filterId),
      skipMigrated = filterType === FilterType.Forum,
      forceLocal,
      recursion
    } = options;
    const isForum = this.isFilterIdForForum(filterId);
    const isBotforum = this.appPeersManager.isBotforum(filterId);
    const isVirtualFilter = this.isVirtualFilter(filterId);
    const isOffline = !!this.apiManager?.isOffline?.();
    if((isForum || isBotforum) && typeof this.hydrateForumTopicsFromLocalCache === 'function') {
      const topicsCache = this.getForumTopicsCache(filterId);
      if(!topicsCache.localHydrated && !topicsCache.topics.size) {
        return this.hydrateForumTopicsFromLocalCache(filterId).then(() => this.getDialogs(options));
      }
    }
    const preparePromise = this.prepareFolderForFilter(filterId);
    if(preparePromise) {
      return preparePromise.then(() => {
        return this.getDialogs(options);
      });
    }
    // let's load only first pages by certain folderId. next pages will load without folder filtering
    const realFolderId = (!REAL_FOLDERS.has(filterId) || this.getOffsetDate(filterId)) && !isVirtualFilter ?
      GLOBAL_FOLDER_ID :
      filterId;
    let curDialogStorage = this.getFolderDialogs(filterId, skipMigrated);
    const indexKey = this.getDialogIndexKeyByFilterId(filterId);
    const isSearchSupported = filterType !== FilterType.Saved;
    const isServerSearchSupported = filterType === FilterType.Forum;
    if(TEST_NO_SAVED && filterType === FilterType.Saved) {
      throw makeError('SAVED_DIALOGS_UNSUPPORTED');
    }
    if(query && isSearchSupported) {
      if(!limit || this.cachedResults.query !== query || this.cachedResults.folderId !== filterId || recursion) {
        this.cachedResults.query = query;
        this.cachedResults.folderId = filterId;
        const index = (isForum || isBotforum) ? this.getForumTopicsCache(filterId).index : this.dialogsIndex;
        const results = index.search(query);
        const dialogs = [];
        if(isForum || isBotforum) {
          for(const topicId of results) {
            const topic = this.getForumTopic(filterId, topicId);
            if(topic) {
              dialogs.push(topic);
            }
          }
        } else {
          for(const peerId of results) {
            const dialog = this.dialogs[peerId];
            if(dialog && dialog.folder_id === filterId) {
              dialogs.push(dialog);
            }
          }
        }
        dialogs.sort((d1, d2) => this.getDialogIndex(d2, indexKey) - this.getDialogIndex(d1, indexKey));
        this.cachedResults.dialogs = dialogs;
        this.cachedResults.count = dialogs.length;
      }
      curDialogStorage = this.cachedResults.dialogs;
    } else {
      this.cachedResults.query = '';
    }
    let offset = this.getOffsetByIndex(curDialogStorage, offsetIndex, indexKey);
    const loadedAll = this.isDialogsLoaded(realFolderId);
    const isEnoughDialogs = curDialogStorage.length >= (offset + limit);
    const buildLocalDialogsResult = () => {
      const dialogs = curDialogStorage.slice(offset, offset + limit);
      return {
        dialogs,
        count: (loadedAll || isOffline) ? curDialogStorage.length : this.getFolder(filterId).count,
        isTopEnd: curDialogStorage.length && ((dialogs[0] && dialogs[0] === curDialogStorage[0]) || this.getDialogIndex(curDialogStorage[0], indexKey) < offsetIndex),
        isEnd: ((isServerSearchSupported && !isOffline ? false : query) || loadedAll || isOffline) && (offset + limit) >= curDialogStorage.length
      };
    };
    if((isServerSearchSupported && !isOffline ? false : query) || loadedAll || isEnoughDialogs || forceLocal || isOffline) {
      return buildLocalDialogsResult();
    }
    return this.appMessagesManager.getTopMessages({
      limit,
      folderId: realFolderId,
      query,
      offsetTopic: (isForum || isBotforum) && (!query || offsetIndex !== undefined) ? curDialogStorage[curDialogStorage.length - 1] : undefined,
      excludeCommunityDialogs: filterType === FilterType.Folder && filterId === FOLDER_ID_ALL
    }).then((result) => {
      if(query) {
        const searchResult = this.getDialogs(Object.assign({}, options, {forceLocal: true, recursion: true}));
        const finishSearchResult = (res) => ({
          ...res,
          count: result.count,
          isEnd: result.isEnd && res.dialogs[res.dialogs.length - 1] === this.cachedResults.dialogs[this.cachedResults.dialogs.length - 1]
        });
        return searchResult instanceof Promise ? searchResult.then(finishSearchResult) : finishSearchResult(searchResult);
      }
      const folder = this.getFolder(filterId);
      folder.count = result.count;
      if(skipMigrated) {
        curDialogStorage = this.getFolderDialogs(filterId, skipMigrated);
      }
      offset = this.getOffsetByIndex(curDialogStorage, offsetIndex, indexKey);
      const dialogs = curDialogStorage.slice(offset, offset + limit);
      return {
        dialogs,
        count: result.isEnd ? curDialogStorage.length : (result.count ?? curDialogStorage.length),
        isTopEnd: curDialogStorage.length && ((dialogs[0] && dialogs[0] === curDialogStorage[0]) || this.getDialogIndex(curDialogStorage[0], indexKey) < offsetIndex),
        isEnd: result.isEnd && curDialogStorage[curDialogStorage.length - 1] === dialogs[dialogs.length - 1]
      };
    }, (error) => {
      if(isOfflineError(error)) {
        return buildLocalDialogsResult();
      }
      throw error;
    });
  },

  async searchFolderDialogs(query, folderId, limit = 20) {
    const isOffline = !!this.apiManager?.isOffline?.();
    const loadedAll = this.isDialogsLoaded(folderId);
    const [{dialogs}, serverPeerIds] = await Promise.all([
      this.getDialogs({query, filterId: folderId, limit, forceLocal: isOffline || undefined}),
      (loadedAll || isOffline) ? [] : this.appUsersManager.searchContacts(query, limit).then(
        ({my_results}) => my_results,
        () => []
      )
    ]);
    const matches = new Map(dialogs.map((dialog) => [dialog.peerId, dialog]));
    const serverDialogs = await Promise.all(serverPeerIds.map((peerId) =>
      this.getDialogOnly(peerId) ?? this.appMessagesManager.reloadConversation(peerId)
    ));
    for(const dialog of serverDialogs) {
      if(dialog && (dialog.folder_id ?? FOLDER_ID_ALL) === folderId) {
        matches.set(dialog.peerId, dialog);
      }
    }
    const page = [...matches.values()].slice(0, limit);
    return {dialogs: page, count: matches.size, isTopEnd: true, isEnd: page.length === matches.size};
  },

  async getUnreadDialogs({
    filterId,
    offsetIndex,
    limit = 20,
    skipMigrated = true,
    keepPeerIds
  }) {
    if(!this.apiManager?.isOffline?.()) {
      await Promise.all([
        this.prepareFolderForFilter(filterId),
        this.appMessagesManager.fillConversations()
      ]).catch((error) => {
        if(!isOfflineError(error)) {
          throw error;
        }
      });
    }
    const {unreadPeerIds} = this.getFolder(filterId);
    const kept = new Set(keepPeerIds);
    const unreadDialogs = this.getFolderDialogs(filterId, skipMigrated).filter((dialog) => {
      const key = getDialogKey(dialog);
      return unreadPeerIds.has(key) || kept.has(key);
    });
    const offset = this.getOffsetByIndex(unreadDialogs, offsetIndex, this.getDialogIndexKeyByFilterId(filterId));
    return {
      dialogs: unreadDialogs.slice(offset, offset + limit),
      count: unreadDialogs.length,
      isEnd: offset + limit >= unreadDialogs.length,
      unreadPeerIds: [...unreadPeerIds]
    };
  },

  async markFolderAsRead(folderId, excludeCollapsedCommunityPeers = false) {
    const folder = this.getFolder(folderId);
    const excludedPeerIds = excludeCollapsedCommunityPeers ?
      new Set(this.appCommunitiesManager.getCollapsedCommunityPeerIds(folderId)) :
      undefined;
    const peerIds = [...folder.unreadPeerIds].filter((peerId) => {
      return !excludedPeerIds?.has(peerId);
    });
    for(const peerId of peerIds) {
      await this.appMessagesManager.markDialogUnread({peerId, read: true});
    }
  }
};
