import safeReplaceObject from '@helpers/object/safeReplaceObject';
import deepEqual from '@helpers/object/deepEqual';
import makeError from '@helpers/makeError';
import isCollapsedCommunity from '@appManagers/utils/communities/isCollapsedCommunity';
import {FOLDER_ID_ALL} from '@appManagers/constants';
import {isCommunityLinkedPeerJoined} from '@appManagers/utils/communities/getCommunityLinkedPeerKind';
import isCommunityChat from '@appManagers/utils/communities/isCommunity';

export class CommunitiesDialogsAndPinningMixin {
  recomputeCommunityDialogByPeer(peerId) {
    const communityId = this.getPeerLinkedCommunityId(peerId);
    if(!communityId ||
      this.scheduledCommunityDialogRecomputes.has(communityId)) {
      return;
    }
    const generationFloor = this.dataGenerationFloor;
    this.scheduledCommunityDialogRecomputes.add(communityId);
    queueMicrotask(() => {
      this.scheduledCommunityDialogRecomputes.delete(communityId);
      if(generationFloor === this.dataGenerationFloor) {
        this.recomputeCommunityDialog(communityId);
      }
    });
  }

  saveCommunityDialog(dialog) {
    const communityId = dialog.community_id.toChatId();
    if(this.evictedCommunityIds.has(communityId)) {
      return;
    }
    this.noteObservedJoinedCommunity(communityId);
    const notifyOverride = this.communityNotifyOverrides.get(communityId);
    if(notifyOverride) {
      if(deepEqual(dialog.notify_settings, notifyOverride)) {
        this.communityNotifyOverrides.delete(communityId);
      } else {
        dialog = Object.assign(Object.assign({}, dialog), {notify_settings: notifyOverride});
      }
    }
    const oldDialog = this.communityDialogs[communityId];
    if(oldDialog) {
      safeReplaceObject(oldDialog, dialog);
    } else {
      this.communityDialogs[communityId] = dialog;
    }
    const peerId = communityId.toPeerId(true);
    const pinnedOrder = this.dialogsStorage.getPinnedOrders(FOLDER_ID_ALL);
    const pinnedIndex = pinnedOrder.indexOf(peerId);
    if(dialog.pFlags.pinned && pinnedIndex === -1) {
      pinnedOrder.unshift(peerId);
      this.dialogsStorage.savePinnedOrders();
    } else if(!dialog.pFlags.pinned && pinnedIndex !== -1) {
      pinnedOrder.splice(pinnedIndex, 1);
      this.dialogsStorage.savePinnedOrders();
    }
    this.appStateManager.pushToState('communityDialogs', Object.assign({}, this.communityDialogs));
    this.syncNeededCommunities();
    this.recomputeCommunityDialog(communityId);
  }

  saveCommunityNotifySettings(communityId, notifySettings) {
    communityId = communityId.toChatId();
    this.communityNotifyOverrides.set(communityId, notifySettings);
    const dialog = this.communityDialogs[communityId];
    if(dialog) {
      dialog.notify_settings = notifySettings;
      this.appStateManager.pushToState('communityDialogs', Object.assign({}, this.communityDialogs));
    }
    this.recomputeCommunityDialog(communityId);
  }

  getCommunityDialog(communityId) {
    return this.computedDialogs[communityId];
  }

  getCollapsedCommunityPeerIds(folderId) {
    const peerIds = new Set();
    for(const communityIdString in this.computedDialogs) {
      const communityId = +communityIdString;
      if(!isCollapsedCommunity(this.appChatsManager.getChat(communityId))) {
        continue;
      }
      for(const dialog of this.computedDialogs[communityId].dialogs) {
        if(folderId === undefined || dialog.folder_id === folderId) {
          peerIds.add(dialog.peerId);
        }
      }
    }
    return [...peerIds];
  }

  getCommunityDialogsCount() {
    return Object.keys(this.communityDialogs).length;
  }

  getCommunityPinStateToken(communityId) {
    communityId = communityId.toChatId();
    const community = this.appChatsManager.getChat(communityId);
    const sourceDialog = this.communityDialogs[communityId];
    const computedDialog = this.computedDialogs[communityId];
    const pinnedOrder = this.dialogsStorage
      .getPinnedOrders(FOLDER_ID_ALL);
    const pinnedOrderIndex = pinnedOrder.indexOf(communityId.toPeerId(true));
    return [
      this.getCommunityDataGeneration(communityId),
      +this.isCommunityMembershipCurrent(communityId),
      (community === null || community === void 0 ? void 0 : community._) || '',
      (community === null || community === void 0 ? void 0 : community._) === 'community' ?
        +!!community.pFlags.left :
        '',
      (community === null || community === void 0 ? void 0 : community._) === 'community' ?
        +!!community.pFlags.collapsed_in_dialogs :
        '',
      sourceDialog ? +!!sourceDialog.pFlags.pinned : '',
      computedDialog ? +!!computedDialog.pFlags.pinned : '',
      pinnedOrderIndex,
      pinnedOrder.length
    ].join(':');
  }

  captureCommunityPinState() {
    const communityIds = new Set([
      ...Object.values(this.appChatsManager.getChats()).filter(isCommunityChat).map((community) => community.id.toChatId()),
      ...Object.keys(this.communityDialogs)
        .map((communityId) => communityId.toChatId()),
      ...Object.keys(this.computedDialogs)
        .map((communityId) => communityId.toChatId())
    ]);
    return new Map([...communityIds].map((communityId) => [
      communityId,
      this.getCommunityPinStateToken(communityId)
    ]));
  }

  // The Communities whose local pin state moved on since `snapshot` was taken —
  // a pinned-dialogs response says nothing trustworthy about them anymore.
  getChangedCommunityIds(snapshot, folderId = FOLDER_ID_ALL) {
    const changedCommunityIds = new Set();
    if(folderId !== FOLDER_ID_ALL) {
      return changedCommunityIds;
    }
    for(const [communityId, token] of snapshot) {
      if(token !== this.getCommunityPinStateToken(communityId)) {
        changedCommunityIds.add(communityId);
      }
    }
    return changedCommunityIds;
  }

  // Puts those Communities back into a server-derived order, each at the spot
  // the local pin order currently gives it.
  restoreCommunityPinPositions(order, changedCommunityIds) {
    if(!changedCommunityIds.size) {
      return order.slice();
    }
    const changedPeerIds = new Set([...changedCommunityIds]
      .map((communityId) => communityId.toPeerId(true)));
    const reconciledOrder = order.filter((peerId) => {
      return !changedPeerIds.has(peerId);
    });
    const currentOrder = this.dialogsStorage
      .getPinnedOrders(FOLDER_ID_ALL);
    for(const communityId of changedCommunityIds) {
      const peerId = communityId.toPeerId(true);
      const currentIndex = currentOrder.indexOf(peerId);
      if(currentIndex === -1) {
        continue;
      }
      const previousPeerId = currentOrder
        .slice(0, currentIndex)
        .reverse()
        .find((currentPeerId) => reconciledOrder.includes(currentPeerId));
      const nextPeerId = currentOrder
        .slice(currentIndex + 1)
        .find((currentPeerId) => reconciledOrder.includes(currentPeerId));
      const insertIndex = previousPeerId !== undefined ?
        reconciledOrder.indexOf(previousPeerId) + 1 :
        nextPeerId !== undefined ?
          reconciledOrder.indexOf(nextPeerId) :
          Math.min(currentIndex, reconciledOrder.length);
      reconciledOrder.splice(insertIndex, 0, peerId);
    }
    return reconciledOrder;
  }

  recomputeCommunityDialog(communityId) {
    communityId = communityId.toChatId();
    if(!this.managersReady) {
      this.pendingCommunityDialogRecomputes.add(communityId);
      return;
    }
    this.pendingCommunityDialogRecomputes.delete(communityId);
    const community = this.appChatsManager.getChat(communityId);
    const sourceDialog = this.communityDialogs[communityId];
    const isJoined = this.joinedCommunityIds === null ||
      this.joinedCommunityIds.includes(communityId);
    const canHaveDialog = (community === null || community === void 0 ? void 0 : community._) === 'community' &&
      !community.pFlags.left &&
      !this.evictedCommunityIds.has(communityId) &&
      isJoined;
    const oldDialog = this.computedDialogs[communityId];
    if(!canHaveDialog) {
      if(oldDialog) {
        delete this.computedDialogs[communityId];
        this.mirrorCommunityDialog(communityId);
      }
      return;
    }
    const dialogs = this.getLinkedPeerIds(communityId)
      .map((peerId) => this.dialogsStorage.getDialogOnly(peerId))
      .filter((dialog) => !!dialog)
      .sort((a, b) => {
        return this.dialogsStorage.getDialogActivityDate(b) -
          this.dialogsStorage.getDialogActivityDate(a);
      });
    const joinedDialogs = dialogs.filter((dialog) => {
      const peer = dialog.peerId.isUser() ?
        this.appUsersManager.getUser(dialog.peerId.toUserId()) :
        this.appChatsManager.getChat(dialog.peerId.toChatId());
      return isCommunityLinkedPeerJoined(peer, dialog);
    });
    const pinnedOrder = this.dialogsStorage.getPinnedOrders(FOLDER_ID_ALL);
    const pinnedOrderIndex = pinnedOrder.indexOf(communityId.toPeerId(true));
    const pinned = pinnedOrderIndex !== -1;
    const mutedPeerIds = dialogs.filter((dialog) => {
      return this.appNotificationsManager.isPeerLocalMuted({
        peerId: dialog.peerId,
        respectType: true
      });
    }).map((dialog) => dialog.peerId);
    const mutedPeerIdSet = new Set(mutedPeerIds);
    const unreadStates = joinedDialogs.map((dialog) => {
      return this.dialogsStorage.getDialogUnreadState(dialog, mutedPeerIdSet.has(dialog.peerId));
    });
    const dialog = {
      _: 'communityDialog',
      communityId,
      pFlags: pinned ? {pinned: true} : {},
      notifySettings: this.communityNotifyOverrides.get(communityId) ||
        (sourceDialog === null || sourceDialog === void 0 ? void 0 : sourceDialog.notify_settings) ||
        {_: 'peerNotifySettings'},
      dialogs,
      joinedDialogs,
      lastDialogs: joinedDialogs.slice(0, 20),
      mutedPeerIds,
      sortDate: Math.max(0, ...joinedDialogs.map((dialog) => {
        return this.dialogsStorage.getDialogActivityDate(dialog);
      })),
      pinnedOrderIndex,
      pinnedOrderLength: pinnedOrder.length,
      unreadCount: unreadStates.reduce((count, unread) => count + +!!unread.count, 0),
      unreadMessagesCount: unreadStates.reduce((count, unread) => {
        return count + unread.messages;
      }, 0),
      unreadUnmutedCount: unreadStates.reduce((count, unread) => count + +unread.unmuted, 0),
      unreadMarked: unreadStates.some((unread) => unread.markOnly),
      unreadMentionsCount: joinedDialogs.reduce((count, dialog) => {
        return count + (dialog.unread_mentions_count || 0);
      }, 0),
      unreadReactionsCount: joinedDialogs.reduce((count, dialog) => {
        return count + (dialog.unread_reactions_count || 0);
      }, 0),
      unreadPollVotesCount: joinedDialogs.reduce((count, dialog) => {
        return count + (dialog.unread_poll_votes_count || 0);
      }, 0)
    };
    if(oldDialog) {
      safeReplaceObject(oldDialog, dialog);
    } else {
      this.computedDialogs[communityId] = dialog;
    }
    this.mirrorCommunityDialog(communityId);
  }

  syncNeededCommunities() {
    const peerIds = new Set();
    for(const community of Object.values(this.appChatsManager.getChats()).filter(isCommunityChat)) {
      if(community._ === 'community' &&
        !community.pFlags.left &&
        !this.evictedCommunityIds.has(community.id.toChatId())) {
        peerIds.add(community.id.toPeerId(true));
      }
    }
    for(const communityId in this.communityDialogs) {
      peerIds.add(communityId.toChatId().toPeerId(true));
    }
    for(const communityId of this.joinedCommunityIds || []) {
      peerIds.add(communityId.toPeerId(true));
    }
    this.peersStorage.requestPeersForKey(peerIds, 'community');
  }

  handleCommunityDialogPinned(communityId, pinned, folderId = FOLDER_ID_ALL) {
    communityId = communityId.toChatId();
    if(pinned &&
      (!this.isCommunityMembershipCurrent(communityId) ||
        !isCollapsedCommunity(this.appChatsManager.getChat(communityId)))) {
      return;
    }
    const peerId = communityId.toPeerId(true);
    const order = this.dialogsStorage.getPinnedOrders(folderId);
    const index = order.indexOf(peerId);
    if(index !== -1) {
      order.splice(index, 1);
    }
    if(pinned) {
      order.unshift(peerId);
    }
    this.dialogsStorage.savePinnedOrders();
    const sourceDialog = this.communityDialogs[communityId];
    if(sourceDialog) {
      if(pinned) {
        sourceDialog.pFlags.pinned = true;
      } else {
        delete sourceDialog.pFlags.pinned;
      }
      this.appStateManager.pushToState('communityDialogs', Object.assign({}, this.communityDialogs));
    }
    this.recomputeCommunityDialog(communityId);
  }

  sanitizePinnedDialogsOrder(order) {
    return order.filter((peerId) => {
      if(peerId.isUser()) {
        return true;
      }
      const communityId = peerId.toChatId();
      if(!this.isCommunity(communityId)) {
        return true;
      }
      return this.isCommunityMembershipCurrent(communityId) &&
        isCollapsedCommunity(this.appChatsManager.getChat(communityId));
    });
  }

  handlePinnedDialogsOrder(folderId = FOLDER_ID_ALL) {
    if(folderId !== FOLDER_ID_ALL) {
      return;
    }
    this.recomputeAllCommunityDialogs();
  }

  isCommunityMuted(communityId) {
    var _a;
    const settings = (_a = this.getCommunityDialog(communityId.toChatId())) === null || _a === void 0 ? void 0 : _a.notifySettings;
    return !!settings && this.appNotificationsManager.isMuted(settings);
  }

  muteCommunity(communityId, muteUntil) {
    const currentState = this.assertCommunityDataCurrent(communityId);
    return this.appNotificationsManager.updateNotifySettings(this.appPeersManager.getInputNotifyPeerById({
      peerId: currentState.communityId.toPeerId(true)
    }), {
      _: 'inputPeerNotifySettings',
      mute_until: muteUntil
    });
  }

  async markCommunityRead(communityId) {
    var _a;
    const currentState = this.assertCommunityDataCurrent(communityId);
    const peerIds = ((_a = this.getCommunityDialog(currentState.communityId)) === null || _a === void 0 ? void 0 : _a.joinedDialogs.map(({peerId}) => peerId)) || [];
    for(const peerId of peerIds) {
      if(!this.isCommunityDataCurrent(currentState.communityId, currentState.generation)) {
        return;
      }
      await this.appMessagesManager.setUnreadMark({peerId, unread: false});
    }
    if(!this.isCommunityDataCurrent(currentState.communityId, currentState.generation)) {
      return;
    }
    this.recomputeCommunityDialog(currentState.communityId);
  }

  toggleCommunityPin(communityId, pinned) {
    var _a;
    communityId = communityId.toChatId();
    if(pinned === undefined) {
      pinned = !((_a = this.getCommunityDialog(communityId)) === null || _a === void 0 ? void 0 : _a.pFlags.pinned);
    }
    return this.enqueueCommunityMutation(communityId, () => {
      return this.toggleCommunityPinNow(communityId, !!pinned);
    });
  }

  async toggleCommunityPinNow(communityId, pinned) {
    const dialog = this.getCommunityDialog(communityId);
    const community = this.appChatsManager.getChat(communityId);
    if(!dialog ||
      !this.isCommunityMembershipCurrent(communityId) ||
      (community === null || community === void 0 ? void 0 : community._) !== 'community' ||
      community.pFlags.left) {
      throw makeError('CHANNEL_INVALID');
    }
    if(!!dialog.pFlags.pinned === pinned) {
      return;
    }
    if(pinned && !community.pFlags.collapsed_in_dialogs) {
      return;
    }
    const generation = this.getCommunityDataGeneration(communityId);
    const peerId = communityId.toPeerId(true);
    await this.appMessagesManager.setDialogPin({
      peerId,
      pinned,
      folderId: FOLDER_ID_ALL,
      applyUpdate: false
    });
    if(!this.isCommunityDataCurrent(communityId, generation)) {
      return;
    }
    const currentCommunity = this.appChatsManager.getChat(communityId);
    if(pinned &&
      ((currentCommunity === null || currentCommunity === void 0 ? void 0 : currentCommunity._) !== 'community' ||
        !currentCommunity.pFlags.collapsed_in_dialogs)) {
      return;
    }
    this.appMessagesManager.applyDialogPinUpdate({
      peerId,
      pinned,
      folderId: FOLDER_ID_ALL
    });
  }

  toggleCollapsedInDialogs(communityId, collapsed) {
    communityId = communityId.toChatId();
    return this.enqueueCommunityMutation(communityId, () => {
      return this.toggleCollapsedInDialogsNow(communityId, collapsed);
    });
  }

  toggleCollapsedInDialogsNow(communityId, collapsed) {
    var _a;
    const community = this.appChatsManager.getChat(communityId);
    if(!this.isCommunityMembershipCurrent(communityId) ||
      (community === null || community === void 0 ? void 0 : community._) !== 'community' ||
      community.pFlags.left) {
      return Promise.reject(makeError('CHANNEL_INVALID'));
    }
    const wasCollapsed = !!community.pFlags.collapsed_in_dialogs;
    if(wasCollapsed === collapsed) {
      return Promise.resolve();
    }
    const generation = this.getCommunityDataGeneration(communityId);
    const wasPinned = !!((_a = this.getCommunityDialog(communityId)) === null || _a === void 0 ? void 0 : _a.pFlags.pinned);
    this.appChatsManager.saveApiChat(Object.assign(Object.assign({}, community), {pFlags: Object.assign(Object.assign({}, community.pFlags), {collapsed_in_dialogs: collapsed || undefined})}), true);
    if(!collapsed && wasPinned) {
      this.handleCommunityDialogPinned(communityId, false);
    }
    return this.apiManager.invokeApi('communities.toggleCommunityCollapsedInDialogs', {
      collapsed: collapsed || undefined,
      community: this.appChatsManager.getChannelInput(communityId)
    }).then((updates) => {
      if(this.isCommunityDataCurrent(communityId, generation)) {
        this.apiUpdatesManager.processUpdateMessage(updates);
      }
    }, (error) => {
      if(this.isCommunityDataCurrent(communityId, generation)) {
        const current = this.appChatsManager.getChat(communityId);
        if((current === null || current === void 0 ? void 0 : current._) === 'community') {
          this.appChatsManager.saveApiChat(Object.assign(Object.assign({}, current), {pFlags: Object.assign(Object.assign({}, current.pFlags), {collapsed_in_dialogs: wasCollapsed || undefined})}), true);
        }
        if(wasPinned) {
          this.handleCommunityDialogPinned(communityId, true);
        }
      }
      throw error;
    });
  }
}
