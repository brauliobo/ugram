import {FOLDER_ID_ALL, REAL_FOLDERS} from '@appManagers/constants';
import indexOfAndSplice from '@helpers/array/indexOfAndSplice';
import defineNotNumerableProperties from '@helpers/object/defineNotNumerableProperties';
import {isDialog} from '@appManagers/utils/dialogs/isDialog';
import getDialogKey from '@appManagers/utils/dialogs/getDialogKey';
import {
  extractPinnedOrderFromDialogs,
  getPinnedDateByPosition,
  normalizePinnedOrder
} from '@appManagers/utils/dialogs/getDialogPinnedIndex';

export const pinnedMethods = {
  handleDialogUnpinning(dialog, folderId) {
    delete dialog.pFlags.pinned;
    indexOfAndSplice(this.getPinnedOrders(folderId), getDialogKey(dialog));
    this.savePinnedOrders();
  },

  savePinnedOrders() {
    this.appStateManager.pushToState('pinnedOrders', this.pinnedOrders);
  },

  resetPinnedOrder(folderId) {
    this.getPinnedOrders(folderId).length = 0;
  },

  getPinnedOrders(folderId) {
    let orders = this.pinnedOrders[folderId];
    if(!orders && this.isVirtualFilter(folderId)) {
      defineNotNumerableProperties(this.pinnedOrders, [folderId]);
      orders = this.pinnedOrders[folderId] = [];
    }
    return orders;
  },

  /**
   * How many pins the user can actually see in the folder, which is what the pin limit is
   * about. A member chat of a folded Community is hidden from the real folders (see
   * AutonomousDialogList.testDialogForFilter), so its pin holds a slot that can neither be
   * seen nor unpinned there. tdesktop drops such a history from the folder's local pinned
   * list when the Community folds (Entry::removeFromChatList), so its limit ignores them
   * too — the server still has the last word on the actual request.
   */
  getVisiblePinnedCount(folderId) {
    const orders = this.getPinnedOrders(folderId);
    if(!REAL_FOLDERS.has(folderId)) {
      return orders.length;
    }
    const hiddenPeerIds = new Set(this.appCommunitiesManager.getCollapsedCommunityPeerIds(folderId));
    let count = 0;
    for(const peerId of orders) {
      if(!hiddenPeerIds.has(peerId)) {
        ++count;
      }
    }
    return count;
  },

  isDialogPinned(peerId, folderId) {
    const filter = this.filtersStorage.getFilter(folderId);
    if(filter) {
      return filter.pinnedPeerIds.indexOf(peerId) !== -1;
    }
    return !!this.getDialogOnly(peerId)?.pFlags?.pinned;
  },

  generateDialogPinnedDateByIndex(pinnedIndex) {
    return getPinnedDateByPosition(pinnedIndex);
  },

  generateDialogPinnedDate(dialog) {
    const order = this.getPinnedOrdersByDialog(dialog);
    const dialogKey = getDialogKey(dialog);
    let pinnedIndex = order.indexOf(dialogKey);
    if(pinnedIndex === -1) {
      order.unshift(dialogKey);
      pinnedIndex = 0;
      if(isDialog(dialog)) {
        this.savePinnedOrders();
      }
    }
    return getPinnedDateByPosition(pinnedIndex);
  },

  syncPinnedDialogs(folderId = FOLDER_ID_ALL, {isSaved = false} = {}) {
    const key = isSaved ? 'saved' : folderId;
    this.syncPinnedDialogsPromises ??= new Map();
    const existing = this.syncPinnedDialogsPromises.get(key);
    if(existing) {
      return existing;
    }
    const promise = (isSaved ?
      this.apiManager.invokeApi('messages.getPinnedSavedDialogs') :
      this.apiManager.invokeApi('messages.getPinnedDialogs', {
        folder_id: folderId
      }));
    const communityPinStateTokens = isSaved || !this.appCommunitiesManager?.captureCommunityPinState ?
      undefined :
      this.appCommunitiesManager.captureCommunityPinState();
    const task = promise.then((_result) => {
      let result = _result;
      // A Community whose local pin state changed while this request was in
      // flight outranks the server's view of it: drop it from the response,
      // then put it back into the order at its current local position.
      const changedCommunityIds = communityPinStateTokens ?
        this.appCommunitiesManager.getChangedCommunityIds(communityPinStateTokens, folderId) :
        new Set();
      if(changedCommunityIds.size) {
        const peerResult = result;
        result = Object.assign({}, peerResult, {
          dialogs: peerResult.dialogs.filter((dialog) => {
            return dialog._ !== 'dialogCommunity' ||
              !changedCommunityIds.has(dialog.community_id.toChatId());
          }),
          chats: peerResult.chats.filter((chat) => {
            return (chat._ !== 'community' && chat._ !== 'communityForbidden') ||
              !changedCommunityIds.has(chat.id.toChatId());
          })
        });
      }
      let order = extractPinnedOrderFromDialogs(result.dialogs, {
        folderId: isSaved ? undefined : folderId,
        isSaved,
        getPeerId: (peer) => this.appPeersManager.getPeerId(peer)
      });
      if(changedCommunityIds.size) {
        order = this.appCommunitiesManager.restoreCommunityPinPositions(order, changedCommunityIds);
      }
      this.applyDialogs(result);
      this.handleDialogsPinned(folderId, order);
      this.appCommunitiesManager?.handlePinnedDialogsOrder?.(folderId);
      return order;
    }).finally(() => {
      if(this.syncPinnedDialogsPromises?.get(key) === task) {
        this.syncPinnedDialogsPromises.delete(key);
      }
    });
    this.syncPinnedDialogsPromises.set(key, task);
    return task;
  },

  reconcilePinnedOrderDialogs(folderId, {skipMissingReload = false} = {}) {
    const isForum = this.isFilterIdForForum(folderId);
    const isSaved = folderId === this.appPeersManager?.peerId;
    const isVirtualFolder = isForum || isSaved;
    const order = this.getPinnedOrders(folderId);
    const pinnedSet = new Set(order);
    const reindexDialog = (dialog) => {
      this.pushDialog({dialog, ignoreOffsetDate: true});
      this.appMessagesManager.scheduleHandleNewDialogs(dialog.peerId, dialog);
    };
    for(let i = 0; i < order.length; ++i) {
      const id = order[i];
      if(!isVirtualFolder && this.appCommunitiesManager?.isCommunity?.(id)) {
        continue;
      }
      const peerId = isVirtualFolder ? folderId : id;
      const topicOrSavedId = isVirtualFolder ? id : undefined;
      const dialog = this.getAnyDialog(peerId, topicOrSavedId);
      if(!dialog) {
        if(!skipMissingReload) {
          this.appMessagesManager.scheduleHandleNewDialogs(peerId, dialog);
        }
        continue;
      }
      dialog.pFlags.pinned = true;
      if(isDialog(dialog) && REAL_FOLDERS.has(folderId)) {
        dialog.folder_id = folderId;
      }
      reindexDialog(dialog);
    }
    const candidates = new Set(this.getFolderDialogs(folderId, false));
    if(!isVirtualFolder && REAL_FOLDERS.has(folderId) && this.dialogs) {
      for(const key in this.dialogs) {
        const dialog = this.dialogs[key];
        if(dialog?.pFlags?.pinned && (dialog.folder_id ?? FOLDER_ID_ALL) === folderId) {
          candidates.add(dialog);
        }
      }
    }
    for(const dialog of candidates) {
      if(!dialog?.pFlags?.pinned) {
        continue;
      }
      if(!pinnedSet.has(getDialogKey(dialog))) {
        delete dialog.pFlags.pinned;
        reindexDialog(dialog);
      }
    }
    this.flushMirroredDialogs();
  },

  handleDialogTogglePinned(dialog, pinned, folderId, peerId) {
    const targetPeerId = dialog ? dialog.peerId : peerId;
    const dialogKey = dialog ? getDialogKey(dialog) : peerId;
    if(dialog) {
      if(!pinned) {
        this.handleDialogUnpinning(dialog, folderId);
        this.pushDialog({dialog, ignoreOffsetDate: true});
        this.appMessagesManager.scheduleHandleNewDialogs(dialog.peerId, dialog);
      } else {
        const order = this.getPinnedOrders(folderId);
        indexOfAndSplice(order, dialogKey);
        order.unshift(dialogKey);
        dialog.pFlags.pinned = true;
        if(isDialog(dialog)) {
          this.savePinnedOrders();
        }
      }
      this.reconcilePinnedOrderDialogs(folderId, {skipMissingReload: true});
      return;
    }
    if(dialogKey !== undefined) {
      const order = this.getPinnedOrders(folderId);
      indexOfAndSplice(order, dialogKey);
      if(pinned) {
        order.unshift(dialogKey);
      }
      if(REAL_FOLDERS.has(folderId)) {
        this.savePinnedOrders();
      }
      this.reconcilePinnedOrderDialogs(folderId, {skipMissingReload: true});
    }
    if(targetPeerId !== undefined) {
      this.appMessagesManager.scheduleHandleNewDialogs(targetPeerId, dialog);
    }
  },

  handleDialogsPinned(folderId, order, options = {}) {
    const sanitized = folderId === FOLDER_ID_ALL && this.appCommunitiesManager?.sanitizePinnedDialogsOrder ?
      this.appCommunitiesManager.sanitizePinnedDialogsOrder(order) :
      order.slice();
    const normalized = normalizePinnedOrder(sanitized);
    this.resetPinnedOrder(folderId);
    this.getPinnedOrders(folderId).push(...normalized);
    this.savePinnedOrders();
    this.reconcilePinnedOrderDialogs(folderId, options);
  }
};
