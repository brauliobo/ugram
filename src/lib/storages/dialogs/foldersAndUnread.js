import tsNow from '@helpers/tsNow';
import SearchIndex from '@lib/searchIndex';
import {CAN_HIDE_TOPIC, FOLDER_ID_ALL, FOLDER_ID_ARCHIVE, REAL_FOLDERS} from '@appManagers/constants';
import ctx from '@environment/ctx';
import insertInDescendSortedArray from '@helpers/array/insertInDescendSortedArray';
import getDialogIndexKey from '@appManagers/utils/dialogs/getDialogIndexKey';
import isObject from '@helpers/object/isObject';
import getDialogIndex from '@appManagers/utils/dialogs/getDialogIndex';
import defineNotNumerableProperties from '@helpers/object/defineNotNumerableProperties';
import setDialogIndex from '@appManagers/utils/dialogs/setDialogIndex';
import {isDialog, isSavedDialog, isForumTopic} from '@appManagers/utils/dialogs/isDialog';
import getDialogKey from '@appManagers/utils/dialogs/getDialogKey';
import {
  HIDDEN_GENERAL_TOPIC_PINNED_DATE,
  getPinnedDateByPosition
} from '@appManagers/utils/dialogs/getDialogPinnedIndex';
import {isTempId} from '@appManagers/utils/messages/isTempId';
import {FilterType, GLOBAL_FOLDER_ID, toggleSetMembership} from '@lib/storages/dialogs/shared';

export const foldersAndUnreadMethods = {
  isDialogsLoaded(folderId) {
    return !!this.allDialogsLoaded[folderId];
  },

  setDialogsLoaded(folderId, loaded) {
    const isVirtualFilter = this.isVirtualFilter(folderId);
    if(folderId === GLOBAL_FOLDER_ID && loaded) {
      this.allDialogsLoaded[FOLDER_ID_ALL] = loaded;
      this.allDialogsLoaded[FOLDER_ID_ARCHIVE] = loaded;
    } else {
      if(isVirtualFilter) {
        defineNotNumerableProperties(this.allDialogsLoaded, [folderId]);
      }
      this.allDialogsLoaded[folderId] = loaded;
    }
    if(isVirtualFilter) {
      return;
    }
    if(Array.from(REAL_FOLDERS).every((folderId) => this.allDialogsLoaded[folderId])) {
      this.allDialogsLoaded[GLOBAL_FOLDER_ID] = true;
    }
    this.saveAllDialogsLoaded();
  },

  saveAllDialogsLoaded() {
    this.appStateManager.pushToState('allDialogsLoaded', this.allDialogsLoaded);
  },

  createSearchIndex() {
    return new SearchIndex({
      clearBadChars: true,
      ignoreCase: true,
      latinize: true,
      includeTag: true
    });
  },

  getOffsetDate(folderId) {
    const offsetDate = this.dialogsOffsetDate[folderId] || 0;
    if(folderId === GLOBAL_FOLDER_ID && !offsetDate) {
      // make request not from beginning if we have loaded some dialogs
      return Math.min(...Array.from(REAL_FOLDERS).sort((a, b) => a - b));
    }
    return offsetDate;
  },

  generateFolder(id) {
    const folder = {
      dialogs: [],
      id,
      count: null,
      unreadMessagesCount: 0,
      unreadPeerIds: new Set(),
      unreadUnmutedPeerIds: new Set(),
      unreadMentionsPeerIds: new Set()
    };
    defineNotNumerableProperties(folder, ['dispatchUnreadTimeout', 'unreadVersion', 'cachedUnreadVersion', 'cachedUnreadCount']);
    folder.unreadVersion = 0;
    return folder;
  },

  getFolder(id) {
    return this.folders[id] ?? (this.folders[id] = this.generateFolder(id));
  },

  isVirtualFilter(filterId) {
    return this.getFilterType(filterId) !== FilterType.Folder;
  },

  getFilterType(filterId) {
    if(filterId && filterId < 0 || this.appPeersManager.isBotforum(filterId)) {
      return FilterType.Forum;
    } else if(filterId === this.appPeersManager.peerId) {
      return FilterType.Saved;
    } else {
      return FilterType.Folder;
    }
  },

  isFilterIdForForum(filterId) {
    return filterId && filterId < 0;
  },

  getFilterIdForForum(forumTopic) {
    return forumTopic.peerId;
  },

  getFolderDialogs(id, skipMigrated = true) {
    if(id === GLOBAL_FOLDER_ID) { // * it won't be sorted
      return this.getCachedDialogs(skipMigrated);
    }
    const folder = this.getFolder(id);
    const filterType = this.getFilterType(id);
    if(filterType === FilterType.Forum) {
      return skipMigrated ? folder.dialogs.filter((forumTopic) => !forumTopic.pFlags.hidden) : folder.dialogs;
    } else if(filterType === FilterType.Saved) {
      return folder.dialogs;
    }
    return skipMigrated ? folder.dialogs.filter((dialog) => dialog.migratedTo === undefined) : folder.dialogs;
  },

  getNextDialog(currentPeerId, next, filterId, shownPeerIds) {
    let folder = this.getFolderDialogs(filterId, true);
    if(shownPeerIds) {
      const shown = new Set(shownPeerIds);
      folder = folder.filter(({peerId}) => peerId === currentPeerId || shown.has(peerId));
    }
    let dialog;
    if(!currentPeerId) {
      if(next) {
        dialog = folder[0];
      }
    } else {
      const idx = folder.findIndex((dialog) => dialog.peerId === currentPeerId);
      if(idx !== -1) {
        const nextIndex = next ? idx + 1 : idx - 1;
        dialog = folder[nextIndex];
      }
    }
    return dialog;
  },

  getDialogIndexKeyByFilterId(filterId) {
    if(this.isVirtualFilter(filterId)) {
      return getDialogIndexKey();
    }
    if(REAL_FOLDERS.has(filterId)) {
      return getDialogIndexKey(filterId);
    }
    const filter = this.filtersStorage.getFilter(filterId);
    return getDialogIndexKey(filter.localId);
  },

  isDialogUnmuted(dialog) {
    return !this.appNotificationsManager.isPeerLocalMuted({
      peerId: dialog.peerId,
      respectType: true,
      threadId: isForumTopic(dialog) ? dialog.id : undefined
    });
  },

  getFolderUnreadCount(filterId, excludeCollapsedCommunityPeers = false) {
    const folder = this.getFolder(filterId);
    if(excludeCollapsedCommunityPeers) {
      const excludedPeerIds = new Set(this.appCommunitiesManager.getCollapsedCommunityPeerIds(filterId));
      const getSize = (peerIds) => {
        let count = 0;
        for(const peerId of peerIds) {
          if(!excludedPeerIds.has(peerId)) {
            ++count;
          }
        }
        return count;
      };
      return {
        unreadUnmutedCount: getSize(folder.unreadUnmutedPeerIds),
        unreadCount: getSize(folder.unreadPeerIds),
        unreadMentionsCount: getSize(folder.unreadMentionsPeerIds)
      };
    }
    const version = folder.unreadVersion || 0;
    if(folder.cachedUnreadCount && folder.cachedUnreadVersion === version) {
      return folder.cachedUnreadCount;
    }
    const counts = {
      unreadUnmutedCount: folder.unreadUnmutedPeerIds.size,
      unreadCount: folder.unreadPeerIds.size,
      unreadMentionsCount: folder.unreadMentionsPeerIds.size
    };
    folder.cachedUnreadVersion = version;
    folder.cachedUnreadCount = counts;
    return counts;
  },

  getFoldersUnreadCounts(requests) {
    if(!Array.isArray(requests) || !requests.length) {
      return [];
    }
    return requests.map((req) => {
      if(Array.isArray(req)) {
        return this.getFolderUnreadCount(req[0], !!req[1]);
      }
      return this.getFolderUnreadCount(req.filterId, !!req.excludeCollapsedCommunityPeers);
    });
  },

  getCachedDialogs(skipMigrated) {
    const arrays = Array.from(REAL_FOLDERS).map((folderId) => this.getFolderDialogs(folderId, skipMigrated));
    return [].concat(...arrays);
  },

  setDialogIndexInFilter(dialog, indexKey, filter) {
    let index;
    const isVirtual = this.isVirtualFilter(this.getDialogFilterId(dialog));
    const isRealFolder = isVirtual || REAL_FOLDERS.has(filter.id);
    if(this.filtersStorage.testDialogForFilter(dialog, filter)) {
      const pinnedIds = isVirtual ?
        this.getPinnedOrdersByDialog(dialog) :
        filter.pinnedPeerIds;
      const pinnedKey = getDialogKey(dialog);
      const pinnedIndex = pinnedIds.indexOf(pinnedKey);
      if(pinnedIndex !== -1) {
        index = this.generateDialogIndex(getPinnedDateByPosition(pinnedIndex), true);
      } else if(dialog.pFlags?.pinned || isRealFolder) {
        index = this.generateIndexForDialog(dialog, true, undefined, !isRealFolder);
      } else {
        index = getDialogIndex(dialog) ?? this.generateIndexForDialog(dialog, true);
      }
    }
    return setDialogIndex(dialog, indexKey, index);
  },

  getDialog(peerId, folderId, topicOrSavedId, skipMigrated = true) {
    const folders = [];
    if(topicOrSavedId) {
      folderId = peerId;
    }
    if(folderId === undefined) {
      folders.push(...Array.from(REAL_FOLDERS).map((folderId) => this.getFolder(folderId).dialogs));
    } else {
      folders.push(this.getFolderDialogs(folderId, false));
    }
    let verify;
    if(topicOrSavedId) {
      if(this.isFilterIdForForum(folderId) || this.appPeersManager.isBotforum(peerId)) {
        verify = (dialog) => dialog.id === topicOrSavedId;
      } else {
        verify = (dialog) => dialog.savedPeerId === topicOrSavedId;
      }
    } else {
      verify = (dialog) => dialog.peerId === peerId;
    }
    for(const folder of folders) {
      let i = 0, skipped = 0;
      for(const length = folder.length; i < length; ++i) {
        const dialog = folder[i];
        if(verify(dialog)) {
          return [dialog, i - skipped];
        } else if(skipMigrated && (dialog.pFlags.hidden || dialog.migratedTo !== undefined)) {
          ++skipped;
        }
      }
    }
    return [];
  },

  getDialogOnly(peerId) {
    return this.dialogs[peerId];
  },

  getAnyDialog(peerId, topicOrSavedId) {
    if(topicOrSavedId) {
      return peerId.isUser() && !this.appPeersManager.isBotforum(peerId) ?
        this.savedDialogs[topicOrSavedId] :
        this.getForumTopic(peerId, topicOrSavedId);
    }
    return this.dialogs[peerId];
  },

  getDialogIndex(peerId, indexKey, topicOrSavedId) {
    const dialog = isObject(peerId) ? peerId : this.getAnyDialog(peerId, topicOrSavedId);
    return getDialogIndex(dialog, indexKey);
  },

  generateDialogIndex(date, isPinned, existingIndex) {
    date ?? (date = tsNow(true) + this.timeManager.getServerTimeOffset());
    if(isPinned) {
      return date * 0x10000;
    }
    // Keep exact existing sub-second rank when re-indexing an unchanged activity second
    // (e.g. clicking a chat, marking read, toggling mute) so same-second chats never reorder.
    if(typeof existingIndex === 'number' && Math.floor(existingIndex / 0x10000) === date) {
      return existingIndex;
    }
    const subSecond = typeof performance !== 'undefined' && typeof performance.now === 'function' ?
      Math.floor(((performance.now() * 1000) % 1000000) * 0.065535) :
      Math.floor((Date.now() % 1000) * 65.535);
    const seq = (++this.dialogsNum) & 0xFFFF;
    const prevDate = this._lastDialogIndexDate;
    let slot;
    if(prevDate === date) {
      const prevSlot = this._lastDialogIndexSlot ?? 0;
      slot = Math.min(0xFFFF, Math.max(subSecond, prevSlot + 1));
    } else {
      slot = subSecond || seq;
    }
    this._lastDialogIndexDate = date;
    this._lastDialogIndexSlot = slot;
    return (date * 0x10000) + (slot & 0xFFFF);
  },

  getDialogFilterId(dialog) {
    if(isForumTopic(dialog)) {
      return this.getFilterIdForForum(dialog);
    }
    if(isSavedDialog(dialog)) {
      return dialog.peerId;
    }
    return dialog.folder_id;
  },

  getPinnedOrdersByDialog(dialog) {
    return this.getPinnedOrders(this.getDialogFilterId(dialog));
  },

  processDialogForFilters(dialog, noIndex) {
    if(dialog?._ === 'forumTopic' && isTempId(dialog.id)) {
      return;
    }
    if(!isDialog(dialog)) {
      this.processDialogForFilter(dialog, undefined, noIndex);
      return;
    }
    const filters = this.filtersStorage.getFilters();
    for(const id in filters) {
      const filter = filters[id];
      this.processDialogForFilter(dialog, filter, noIndex);
    }
  },

  processDialogForFilter(dialog, filter, noIndex) {
    const folderId = filter?.id ?? this.getDialogFilterId(dialog);
    const indexKey = this.getDialogIndexKeyByFilterId(folderId);
    const folder = this.getFolder(folderId);
    const dialogs = folder.dialogs;
    const m = {
      dialog: (dialog1) => dialog1.peerId === dialog.peerId,
      forumTopic: (dialog1) => dialog1.id === dialog.id,
      savedDialog: (dialog1) => dialog1.savedPeerId === dialog.savedPeerId
    };
    const cmp = m[dialog._];
    const wasIndex = dialogs.findIndex(cmp);
    const wasDialog = dialogs[wasIndex];
    const wasDialogIndex = this.getDialogIndex(wasDialog, indexKey);
    const newDialogIndex = noIndex ? undefined : this.setDialogIndexInFilter(dialog, indexKey, filter);
    if(wasDialogIndex === newDialogIndex) {
      return false;
    }
    if(!!wasDialogIndex !== !!newDialogIndex) {
      this.prepareFolderUnreadCountModifyingByDialog(folderId, dialog, !!newDialogIndex);
    }
    if(wasIndex !== -1) {
      dialogs.splice(wasIndex, 1);
      if(folder.count !== null) {
        --folder.count;
      }
    }
    if(newDialogIndex) {
      insertInDescendSortedArray(dialogs, dialog, (dialog) => this.getDialogIndex(dialog, indexKey), -1);
      if(wasIndex === -1 && folder.count !== null) {
        ++folder.count;
      }
    }
    return true;
  },

  prepareDialogUnreadCountModifying(dialog, toggle) {
    if(isSavedDialog(dialog)) {
      return () => {};
    }
    const isTopic = isForumTopic(dialog);
    const callbacks = [];
    const folderId = isTopic ? this.getFilterIdForForum(dialog) : dialog.folder_id;
    callbacks.push(this.prepareFolderUnreadCountModifyingByDialog(folderId, dialog, toggle));
    if(!isTopic) {
      const filters = this.filtersStorage.getFilters();
      for(const id in filters) {
        const filter = filters[id];
        if(this.filtersStorage.testDialogForFilter(dialog, filter)) {
          callbacks.push(this.prepareFolderUnreadCountModifyingByDialog(filter.id, dialog, toggle));
        }
      }
    }
    return () => !toggle && callbacks.forEach((callback) => callback());
  },

  prepareFolderUnreadCountModifyingByDialog(folderId, dialog, toggle) {
    if(isSavedDialog(dialog)) {
      if(toggle !== undefined) {
        return;
      }
      return () => {};
    }
    const wasUnreadCount = this.appMessagesManager.getDialogUnreadCount(dialog);
    const wasUnmuted = this.isDialogUnmuted(dialog);
    const wasUnreadMentionsCount = wasUnreadCount ? dialog.unread_mentions_count : 0;
    if(toggle !== undefined) {
      const addMessagesCount = toggle ? wasUnreadCount : -wasUnreadCount;
      this.modifyFolderUnreadCount(
        folderId,
        addMessagesCount,
        !!(toggle && wasUnreadCount),
        !!(toggle && wasUnreadCount && wasUnmuted),
        !!(toggle && wasUnreadMentionsCount),
        dialog,
        !toggle
      );
      return;
    }
    return () => {
      const newUnreadCount = this.appMessagesManager.getDialogUnreadCount(dialog);
      const newUnmuted = this.isDialogUnmuted(dialog);
      const newUnreadMentionsCount = newUnreadCount ? dialog.unread_mentions_count : 0;
      const addMessagesCount = newUnreadCount - wasUnreadCount;
      this.modifyFolderUnreadCount(
        folderId,
        addMessagesCount,
        !!newUnreadCount,
        !!(newUnreadCount && newUnmuted),
        !!newUnreadMentionsCount,
        dialog
      );
    };
  },

  modifyFolderUnreadCount(folderId, addMessagesCount, toggleDialog, toggleUnmuted, toggleMentions, dialog, removing) {
    const {peerId} = dialog;
    const isForum = this.appPeersManager.isForum(peerId);
    const isTopic = isForumTopic(dialog);
    // * a forum's unread state lives in its topics, not in its dialog
    const isForumAggregate = isForum && !isTopic && !dialog.pFlags.view_forum_as_messages;
    if(isForumAggregate && removing) {
      // * the forum is leaving this folder (deleted, left, archived) — its topics are still cached
      // * and still unread, so recomputing the aggregate here would re-add the very peer that's
      // * being removed. No messages were ever counted for a forum either, hence the zero.
      addMessagesCount = 0;
      toggleDialog = toggleUnmuted = toggleMentions = false;
    } else if(isForumAggregate) {
      const forumUnreadCount = this.getForumUnreadCount(peerId);
      if(forumUnreadCount instanceof Promise) {
        forumUnreadCount.then(() => {
          dialog = this.getDialogOnly(peerId);
          const folder = this.getFolder(folderId);
          if(
            !dialog ||
            !this.appPeersManager.isForum(peerId) ||
            !folder ||
            !folder.dialogs.some((dialog) => dialog.peerId === peerId)
          ) {
            return;
          }
          this.modifyFolderUnreadCount(folderId, 0, false, false, false, dialog);
        });
        return;
      } else {
        addMessagesCount = 0;
        toggleDialog = forumUnreadCount.count > 0;
        toggleUnmuted = forumUnreadCount.hasUnmuted;
      }
    }
    const folder = this.getFolder(folderId);
    if(addMessagesCount) {
      folder.unreadMessagesCount = Math.max(0, folder.unreadMessagesCount + addMessagesCount);
    }
    const key = getDialogKey(dialog);
    const unreadChanged = (
      toggleSetMembership(folder.unreadPeerIds, key, toggleDialog) |
      toggleSetMembership(folder.unreadUnmutedPeerIds, key, toggleUnmuted) |
      toggleSetMembership(folder.unreadMentionsPeerIds, key, toggleMentions)
    ) !== 0;
    if(unreadChanged) {
      folder.unreadVersion = (folder.unreadVersion || 0) + 1;
    }
    folder.dispatchUnreadTimeout ??= ctx.setTimeout(() => {
      folder.dispatchUnreadTimeout = undefined;
      const _folder = Object.assign({}, folder);
      delete _folder.dialogs;
      this.rootScope.dispatchEvent('folder_unread', _folder);
      if(isTopic) { // * refresh forum dialog unread count
        this.processChangedUnreadOrUnmuted(peerId);
      }
    }, 0);
  },

  processChangedUnreadOrUnmuted(peerId) {
    const dialog = this.getDialogOnly(peerId);
    if(!dialog) {
      return;
    }
    this.processDialogForFilters(dialog);
    this.prepareDialogUnreadCountModifying(dialog)(); // * because counter won't be changed if only changed muted status
    this.flushMirroredDialogs();
    this.rootScope.dispatchEvent('dialog_unread', {
      peerId,
      dialog
    });
  },

  generateIndexForDialog(dialog, justReturn, message, noPinnedOrderUpdate) {
    if(!justReturn) {
      return;
    }
    const isTopic = isForumTopic(dialog);
    let topDate = 0, isPinned;
    if(isTopic && dialog.pFlags.hidden && CAN_HIDE_TOPIC) { // general topic must be first
      topDate = HIDDEN_GENERAL_TOPIC_PINNED_DATE;
      isPinned = true;
    } else if(dialog.pFlags.pinned && !noPinnedOrderUpdate) {
      topDate = this.generateDialogPinnedDate(dialog);
      isPinned = true;
    } else {
      topDate = this.getDialogActivityDate(dialog, message);
    }
    topDate || (topDate = tsNow(true));
    const indexKey = getDialogIndexKey(dialog.folder_id);
    const existingIndex = getDialogIndex(dialog, indexKey);
    const index = this.generateDialogIndex(topDate, isPinned, existingIndex);
    if(justReturn) {
      return index;
    }
    setDialogIndex(dialog, indexKey, index);
  },

  getDialogActivityDate(dialog, message) {
    const {peerId} = dialog;
    message || (message = this.appMessagesManager.getMessageByPeer(peerId, dialog.top_message));
    let date = message?.date || 0;
    if(isDialog(dialog)) {
      const channelId = this.appPeersManager.isChannel(peerId) && peerId.toChatId();
      if(channelId) {
        const channel = this.appChatsManager.getChat(channelId);
        if(channel.date && channel.date > date) {
          date = channel.date;
        }
      }
    }
    if(
      (isForumTopic(dialog) || isDialog(dialog)) &&
      dialog.draft?._ === 'draftMessage' &&
      dialog.draft.date > date
    ) {
      date = dialog.draft.date;
    }
    return date;
  },

  getDialogUnreadState(dialog, isMuted) {
    const count = this.appMessagesManager.getDialogUnreadCount(dialog);
    if(!count) {
      return {
        count: 0,
        messages: 0,
        markOnly: false,
        unmuted: false
      };
    }
    const forumUnread = this.getForumUnreadCount(dialog.peerId, true);
    if(forumUnread && !(forumUnread instanceof Promise)) {
      const markOnly = !forumUnread.count && !!dialog.pFlags.unread_mark;
      return {
        count,
        messages: forumUnread.count,
        markOnly,
        unmuted: forumUnread.count ?
          forumUnread.hasUnmuted :
          markOnly && !isMuted
      };
    }
    return {
      count,
      messages: dialog.unread_count || 0,
      markOnly: !dialog.unread_count && !!dialog.pFlags.unread_mark,
      unmuted: !isMuted
    };
  }
};
