function forEachCachedLinkedPeer(manager, callback) {
  for(const userId in manager.appUsersManager.getUsers()) {
    const user = manager.appUsersManager.getUser(userId.toUserId());
    if(user && user.linked_community_id) {
      callback(user.id.toPeerId(false), user.linked_community_id.toChatId());
    }
  }
  for(const chatId in manager.appChatsManager.getChats()) {
    const chat = manager.appChatsManager.getChat(chatId.toChatId());
    if((chat === null || chat === void 0 ? void 0 : chat._) === 'channel' && chat.linked_community_id) {
      callback(chat.id.toPeerId(true), chat.linked_community_id.toChatId());
    }
  }
}

export class CommunitiesLinkedPeersMixin {
  getPeerLinkedCommunityId(peerId) {
    var _a, _b, _c;
    let communityId;
    if(peerId.isUser()) {
      communityId = (_b = (_a = this.appUsersManager.getUser(peerId.toUserId())) === null || _a === void 0 ? void 0 : _a.linked_community_id) === null || _b === void 0 ? void 0 : _b.toChatId();
    } else {
      const chat = this.appChatsManager.getChat(peerId.toChatId());
      communityId = (chat === null || chat === void 0 ? void 0 : chat._) === 'channel' ?
        (_c = chat.linked_community_id) === null || _c === void 0 ? void 0 : _c.toChatId() :
        undefined;
    }
    if(communityId) {
      return communityId;
    }
    for(const [linkedCommunityId, peerIds] of this.linkedPeerIds) {
      if(peerIds.has(peerId)) {
        return linkedCommunityId;
      }
    }
  }

  setPeerLinkedCommunityId(peerId, communityId) {
    if(peerId.isUser()) {
      return this.appUsersManager.setLinkedCommunityId(peerId.toUserId(), communityId);
    }
    return this.appChatsManager.setLinkedCommunityId(peerId.toChatId(), communityId);
  }

  getLinkedPeersStorageKey(communityId) {
    return `community_${communityId}`;
  }

  runLinkedPeersBatch(callback) {
    ++this.linkedPeersBatchDepth;
    try {
      return callback();
    } finally {
      if(!--this.linkedPeersBatchDepth) {
        this.flushLinkedCommunities();
      }
    }
  }

  markLinkedCommunityChanged(communityId) {
    if(!communityId) {
      return;
    }
    this.pendingLinkedCommunities.add(communityId.toChatId());
    if(!this.linkedPeersBatchDepth) {
      this.flushLinkedCommunities();
    }
  }

  flushLinkedCommunities() {
    if(!this.pendingLinkedCommunities.size) {
      return;
    }
    const communityIds = [...this.pendingLinkedCommunities];
    this.pendingLinkedCommunities.clear();
    for(const communityId of communityIds) {
      const linkedPeerIds = this.linkedPeerIds.get(communityId) || new Set();
      this.peersStorage.requestPeersForKey(linkedPeerIds, this.getLinkedPeersStorageKey(communityId));
      this.recomputeCommunityDialog(communityId);
    }
  }

  handlePeerLinkedCommunityUpdate({peerId, previousCommunityId, communityId}) {
    previousCommunityId = previousCommunityId === null || previousCommunityId === void 0 ? void 0 : previousCommunityId.toChatId();
    communityId = communityId === null || communityId === void 0 ? void 0 : communityId.toChatId();
    if(String(previousCommunityId || '') === String(communityId || '')) {
      return;
    }
    this.runLinkedPeersBatch(() => {
      if(previousCommunityId) {
        const peerIds = this.linkedPeerIds.get(previousCommunityId);
        peerIds === null || peerIds === void 0 ? void 0 : peerIds.delete(peerId);
        if(peerIds && !peerIds.size) {
          this.linkedPeerIds.delete(previousCommunityId);
        }
        this.markLinkedCommunityChanged(previousCommunityId);
      }
      if(communityId) {
        let peerIds = this.linkedPeerIds.get(communityId);
        if(!peerIds) {
          peerIds = new Set();
          this.linkedPeerIds.set(communityId, peerIds);
        }
        peerIds.add(peerId);
        this.markLinkedCommunityChanged(communityId);
      }
    });
    if(previousCommunityId) {
      const full = this.getCachedFullCommunity(previousCommunityId);
      if(full) {
        const linkedPeers = full.linked_peers.filter(({peer}) => {
          return this.appPeersManager.getPeerId(peer) !== peerId;
        });
        if(linkedPeers.length !== full.linked_peers.length) {
          full.linked_peers = linkedPeers;
          this.appProfileManager.expireCachedFullChat(previousCommunityId);
          this.touchCachedFullCommunity(previousCommunityId);
        }
        if(this.managersReady) {
          this.refreshCommunityFull(previousCommunityId, true);
        }
      }
    }
    if(communityId && this.getCachedFullCommunity(communityId)) {
      this.appProfileManager.expireCachedFullChat(communityId);
      if(this.managersReady) {
        this.refreshCommunityFull(communityId, true);
      }
    }
    if(this.managersReady &&
      peerId.isAnyChat() &&
      String(previousCommunityId || '') !== String(communityId || '')) {
      const dialog = this.dialogsStorage.getDialogOnly(peerId);
      if(dialog) {
        this.rootScope.dispatchEvent('dialog_notify_settings', dialog);
      }
    }
  }

  rebuildLinkedPeerIdsFromCache() {
    const previousCommunityIds = new Set(this.linkedPeerIds.keys());
    const linkedPeerIds = new Map();
    forEachCachedLinkedPeer(this, (peerId, communityId) => {
      let peerIds = linkedPeerIds.get(communityId);
      if(!peerIds) {
        peerIds = new Set();
        linkedPeerIds.set(communityId, peerIds);
      }
      peerIds.add(peerId);
    });
    this.linkedPeerIds = linkedPeerIds;
    this.runLinkedPeersBatch(() => {
      for(const communityId of new Set([
        ...previousCommunityIds,
        ...linkedPeerIds.keys()
      ])) {
        this.markLinkedCommunityChanged(communityId);
      }
    });
  }

  collectCachedLinkedPeerIds(communityId) {
    const peerIds = new Set();
    const targetCommunityId = String(communityId);
    forEachCachedLinkedPeer(this, (peerId, linkedCommunityId) => {
      if(String(linkedCommunityId) === targetCommunityId) {
        peerIds.add(peerId);
      }
    });
    return peerIds;
  }

  restoreCachedLinkedPeerIds(communityIds) {
    this.runLinkedPeersBatch(() => {
      for(const communityId of communityIds) {
        const peerIds = this.collectCachedLinkedPeerIds(communityId);
        if(!peerIds.size) {
          continue;
        }
        this.linkedPeerIds.set(communityId, peerIds);
        this.markLinkedCommunityChanged(communityId);
      }
    });
  }

  reconcileLinkedPeers(communityId, linkedPeers) {
    const oldPeerIds = new Set(this.linkedPeerIds.get(communityId));
    for(const peerId of this.collectCachedLinkedPeerIds(communityId)) {
      oldPeerIds.add(peerId);
    }
    const newPeerIds = new Set();
    for(const linkedPeer of linkedPeers) {
      const peerId = this.appPeersManager.getPeerId(linkedPeer.peer);
      if(!peerId) {
        continue;
      }
      newPeerIds.add(peerId);
    }
    this.peersStorage.requestPeersForKey(newPeerIds, this.getLinkedPeersStorageKey(communityId));
    this.runLinkedPeersBatch(() => {
      for(const peerId of newPeerIds) {
        this.setPeerLinkedCommunityId(peerId, communityId);
      }
      for(const peerId of oldPeerIds) {
        if(!newPeerIds.has(peerId) &&
          String(this.getPeerLinkedCommunityId(peerId)) === String(communityId)) {
          this.setPeerLinkedCommunityId(peerId);
        }
      }
      this.linkedPeerIds.set(communityId, newPeerIds);
      this.markLinkedCommunityChanged(communityId);
    });
  }

  reconcileCachedPeerLink(communityId, peerId, action) {
    communityId = communityId.toChatId();
    const fullCommunity = this.getCachedFullCommunity(communityId);
    if(!fullCommunity) {
      return false;
    }
    const linkedPeers = fullCommunity.linked_peers.slice();
    const index = linkedPeers.findIndex((linkedPeer) => {
      return this.appPeersManager.getPeerId(linkedPeer.peer) === peerId;
    });
    if(action === 'deleted') {
      if(index !== -1) {
        linkedPeers.splice(index, 1);
      }
    } else {
      const linkedPeer = index === -1 ? {
        _: 'communityPeer',
        pFlags: {},
        peer: this.appPeersManager.getOutputPeer(peerId)
      } : Object.assign({}, linkedPeers[index]);
      linkedPeer.visible = action === 'visible';
      if(index === -1) {
        linkedPeers.push(linkedPeer);
      } else {
        linkedPeers[index] = linkedPeer;
      }
    }
    fullCommunity.linked_peers = linkedPeers;
    this.reconcileLinkedPeers(communityId, linkedPeers);
    this.touchCachedFullCommunity(communityId);
    return true;
  }

  clearCommunityPeerLinks(communityId) {
    communityId = communityId.toChatId();
    const linkedPeerIds = new Set([
      ...(this.linkedPeerIds.get(communityId) || []),
      ...this.collectCachedLinkedPeerIds(communityId)
    ]);
    this.runLinkedPeersBatch(() => {
      for(const peerId of linkedPeerIds) {
        if(String(this.getPeerLinkedCommunityId(peerId)) === String(communityId)) {
          this.setPeerLinkedCommunityId(peerId);
        }
      }
    });
  }

  getLinkedPeerIds(communityId) {
    return [...(this.linkedPeerIds.get(communityId) || [])];
  }

  togglePeerLink(options) {
    const canRun = options.action === 'deleted' ?
      (generation) => {
        return this.isCommunityDataGenerationCurrent(options.communityId, generation) && String(this.getPeerLinkedCommunityId(options.peerId)) ===
          String(options.communityId);
      } :
      undefined;
    return this.enqueueCommunityMutation(options.communityId, (generation) => {
      return this.togglePeerLinkNow(options, generation);
    }, canRun);
  }

  async togglePeerLinkNow(options, generation) {
    const {communityId, peerId, action} = options;
    const generationFloor = this.dataGenerationFloor;
    try {
      await this.apiManager.invokeApi('communities.togglePeerLink', {
        visible: action === 'visible' || undefined,
        hidden: action === 'hidden' || undefined,
        deleted: action === 'deleted' || undefined,
        community: this.appChatsManager.getChannelInput(communityId),
        peer: this.appPeersManager.getInputPeerById(peerId)
      });
    } catch(error) {
      if(action === 'deleted' ||
        error.type !== 'COMMUNITY_REQUEST_CREATED') {
        throw error;
      }
      if(this.isCommunityDataCurrent(communityId, generation)) {
        this.refreshFullAfterMutation(communityId, generation);
      }
      return {status: 'requested'};
    }
    const isCurrent = this.isCommunityDataCurrent(communityId, generation);
    if(action === 'deleted') {
      const canApplyDetachedDelete = generationFloor === this.dataGenerationFloor &&
        String(this.getPeerLinkedCommunityId(peerId)) === String(communityId) &&
        (this.isCommunityDataGenerationCurrent(communityId, generation) ||
          this.evictedCommunityIds.has(communityId));
      if(canApplyDetachedDelete) {
        const reconciledFull = this.reconcileCachedPeerLink(communityId, peerId, action);
        if(!reconciledFull) {
          this.setPeerLinkedCommunityId(peerId);
        }
      }
      if(isCurrent) {
        this.refreshFullAfterMutation(communityId, generation);
      }
      return {status: 'unlinked'};
    }
    if(!isCurrent) {
      return {status: 'linked'};
    }
    const oldCommunityId = this.getPeerLinkedCommunityId(peerId);
    if(oldCommunityId &&
      String(oldCommunityId) !== String(communityId)) {
      if(!this.reconcileCachedPeerLink(oldCommunityId, peerId, 'deleted')) {
        this.recomputeCommunityDialog(oldCommunityId);
      }
      this.refreshFullAfterMutation(oldCommunityId, this.getCommunityDataGeneration(oldCommunityId));
    }
    const reconciledFull = this.reconcileCachedPeerLink(communityId, peerId, action);
    if(!reconciledFull) {
      this.setPeerLinkedCommunityId(peerId, communityId);
    }
    this.refreshFullAfterMutation(communityId, generation);
    return {status: 'linked'};
  }
}
