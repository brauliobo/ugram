function getFullCommunityLinkedPeerIdSet(manager, linkedPeers) {
  return new Set(linkedPeers.map(({peer}) => manager.appPeersManager.getPeerId(peer)));
}

export class CommunitiesPeerLinkRequestsMixin {
  makeStalePeerLinkRequestsState(totalCount, requests) {
    return totalCount ? {
      loaded: false,
      totalCount,
      requests
    } : {
      loaded: true,
      totalCount: 0,
      requests: []
    };
  }

  handlePendingJoinRequestsUpdate(update) {
    var _a, _b, _c;
    const communityId = this.appPeersManager.getPeerId(update.peer).toChatId();
    if(!this.isCommunity(communityId)) {
      return false;
    }
    const count = Math.max(0, update.requests_pending);
    const oldState = this.peerLinkRequests.get(communityId);
    const oldCount = (_c = (_a = oldState === null || oldState === void 0 ? void 0 : oldState.totalCount) !== null && _a !== void 0 ? _a : (_b = this.getCachedFullCommunity(communityId)) === null || _b === void 0 ? void 0 : _b.peer_link_requests_pending) !== null && _c !== void 0 ? _c : 0;
    this.invalidatePeerLinkRequestsFetch(communityId);
    this.peerLinkRequests.set(communityId, this.makeStalePeerLinkRequestsState(count, count >= oldCount ? (oldState === null || oldState === void 0 ? void 0 : oldState.requests.slice(0, count)) || [] : []));
    this.setPendingRequestsCount(communityId, count);
    return true;
  }

  invalidatePeerLinkRequestsFetch(communityId) {
    const generation = (this.peerLinkRequestsGeneration.get(communityId) || 0) + 1;
    this.peerLinkRequestsGeneration.set(communityId, generation);
    return generation;
  }

  setPendingRequestsCount(communityId, count) {
    const fullCommunity = this.getCachedFullCommunity(communityId);
    if(fullCommunity) {
      fullCommunity.peer_link_requests_pending = Math.max(0, count);
      this.touchCachedFullCommunity(communityId);
    }
    this.mirrorCommunityPeerLinkRequests(communityId);
  }

  reconcilePeerLinkRequestsWithFull(communityId, fullCommunity) {
    const state = this.peerLinkRequests.get(communityId);
    if(!(state === null || state === void 0 ? void 0 : state.loaded) &&
      !this.peerLinkRequestsGeneration.has(communityId)) {
      return;
    }
    this.invalidatePeerLinkRequestsFetch(communityId);
    if(state) {
      const totalCount = Math.max(0, fullCommunity.peer_link_requests_pending || 0);
      const linkedPeerIds = getFullCommunityLinkedPeerIdSet(this, fullCommunity.linked_peers);
      this.peerLinkRequests.set(communityId, this.makeStalePeerLinkRequestsState(totalCount, state.requests.filter((request) => {
        return !linkedPeerIds.has(this.appPeersManager.getPeerId(request.peer));
      })));
      this.mirrorCommunityPeerLinkRequests(communityId);
    }
  }

  getPeerLinkRequests(options) {
    return this.enqueueCommunityMutation(options.communityId, (generation) => {
      return this.getPeerLinkRequestsNow(options, generation);
    });
  }

  async getPeerLinkRequestsNow(options, communityGeneration) {
    var _a;
    const {communityId, offset = '', limit = 100} = options;
    const oldState = this.peerLinkRequests.get(communityId);
    const generation = offset ?
      (this.peerLinkRequestsGeneration.get(communityId) || 0) :
      this.invalidatePeerLinkRequestsFetch(communityId);
    const expectedOffset = oldState === null || oldState === void 0 ? void 0 : oldState.nextOffset;
    const result = await this.apiManager.invokeApi('communities.getPeerLinkRequests', {
      community: this.appChatsManager.getChannelInput(communityId),
      offset,
      limit
    });
    const isCommunityCurrent = this.isCommunityDataCurrent(communityId, communityGeneration);
    const isRequestGenerationCurrent = this.peerLinkRequestsGeneration.get(communityId) === generation;
    const isPageCurrent = !offset || (!!oldState &&
      expectedOffset === offset &&
      this.peerLinkRequests.get(communityId) === oldState);
    if(!isCommunityCurrent ||
      !isRequestGenerationCurrent ||
      !isPageCurrent) {
      if(!offset &&
        isCommunityCurrent &&
        !isRequestGenerationCurrent &&
        (((_a = this.getCachedFullCommunity(communityId)) === null || _a === void 0 ? void 0 : _a.peer_link_requests_pending) || 0) > 0) {
        return this.getPeerLinkRequestsNow(options, communityGeneration);
      }
      return result;
    }
    this.appPeersManager.saveApiPeers(result);
    const requests = offset && oldState ?
      oldState.requests.slice() :
      [];
    const known = new Set(requests.map((request) => this.appPeersManager.getPeerId(request.peer)));
    for(const request of result.requests) {
      const peerId = this.appPeersManager.getPeerId(request.peer);
      if(!known.has(peerId)) {
        known.add(peerId);
        requests.push(request);
      }
    }
    this.peerLinkRequests.set(communityId, {
      loaded: true,
      totalCount: result.total_count,
      requests,
      nextOffset: result.next_offset
    });
    this.setPendingRequestsCount(communityId, result.total_count);
    return result;
  }

  removePeerLinkRequest(communityId, peerId) {
    const state = this.peerLinkRequests.get(communityId);
    if(!state) {
      return false;
    }
    const index = state.requests.findIndex((request) => {
      return this.appPeersManager.getPeerId(request.peer) === peerId;
    });
    if(index === -1) {
      return false;
    }
    state.requests.splice(index, 1);
    state.totalCount = Math.max(0, state.totalCount - 1);
    this.setPendingRequestsCount(communityId, state.totalCount);
    return true;
  }

  addApprovedPeerLinkRequests(communityId, requests) {
    communityId = communityId.toChatId();
    const fullCommunity = this.getCachedFullCommunity(communityId);
    if(!fullCommunity) {
      return;
    }
    const previousLinkedPeers = fullCommunity.linked_peers;
    const optimisticLinkedPeers = previousLinkedPeers.slice();
    const linkedPeerIds = getFullCommunityLinkedPeerIdSet(this, optimisticLinkedPeers);
    for(const request of requests) {
      const peerId = this.appPeersManager.getPeerId(request.peer);
      if(linkedPeerIds.has(peerId)) {
        continue;
      }
      linkedPeerIds.add(peerId);
      optimisticLinkedPeers.push({
        _: 'communityPeer',
        pFlags: {},
        visible: !!request.pFlags.visible,
        peer: request.peer
      });
    }
    if(optimisticLinkedPeers.length !== previousLinkedPeers.length) {
      fullCommunity.linked_peers = optimisticLinkedPeers;
      this.touchCachedFullCommunity(communityId);
    } else {
      return {
        fullCommunity,
        previousLinkedPeers,
        optimisticLinkedPeers: previousLinkedPeers
      };
    }
    return {
      fullCommunity,
      previousLinkedPeers,
      optimisticLinkedPeers
    };
  }

  rollbackApprovedPeerLinkRequests(communityId, snapshot, pendingRequestsCount) {
    communityId = communityId.toChatId();
    if(!snapshot ||
      this.getCachedFullCommunity(communityId) !== snapshot.fullCommunity ||
      snapshot.fullCommunity.linked_peers !== snapshot.optimisticLinkedPeers) {
      return false;
    }
    snapshot.fullCommunity.linked_peers = snapshot.previousLinkedPeers;
    snapshot.fullCommunity.peer_link_requests_pending = Math.max(0, pendingRequestsCount);
    this.touchCachedFullCommunity(communityId);
    return true;
  }

  canRestorePeerLinkRequestSnapshot(communityId, snapshot) {
    const fullCommunity = this.getCachedFullCommunity(communityId);
    if(!fullCommunity) {
      return true;
    }
    if((fullCommunity.peer_link_requests_pending || 0) !== snapshot.totalCount) {
      return false;
    }
    const linkedPeerIds = getFullCommunityLinkedPeerIdSet(this, fullCommunity.linked_peers);
    return !snapshot.requests.some((request) => {
      return linkedPeerIds.has(this.appPeersManager.getPeerId(request.peer));
    });
  }

  async applyPeerLinkRequestApproval(options) {
    const {communityId, reject, generation, getRequests, getSuccessPeerIds, updatePendingState, invoke} = options;
    this.invalidatePeerLinkRequestsFetch(communityId);
    const oldState = this.peerLinkRequests.get(communityId);
    const snapshot = oldState ? Object.assign(Object.assign({}, oldState), {requests: oldState.requests.slice()}) : undefined;
    const approvedRequests = !reject && snapshot ? getRequests(snapshot) : [];
    const successPeerIds = reject ? [] : getSuccessPeerIds(snapshot);
    updatePendingState(oldState);
    const linkedPeersSnapshot = snapshot ?
      this.addApprovedPeerLinkRequests(communityId, approvedRequests) :
      undefined;
    try {
      await invoke();
    } catch(error) {
      const currentState = this.peerLinkRequests.get(communityId);
      if(this.isCommunityDataCurrent(communityId, generation) &&
        snapshot &&
        (currentState === oldState ||
          currentState === undefined ||
          (!currentState.loaded &&
            currentState.totalCount === snapshot.totalCount))) {
        if(linkedPeersSnapshot) {
          this.rollbackApprovedPeerLinkRequests(communityId, linkedPeersSnapshot, snapshot.totalCount);
        }
        if(this.canRestorePeerLinkRequestSnapshot(communityId, snapshot)) {
          this.peerLinkRequests.set(communityId, snapshot);
          this.mirrorCommunityPeerLinkRequests(communityId);
        }
      }
      throw error;
    }
    if(!this.isCommunityDataCurrent(communityId, generation)) {
      return;
    }
    for(const peerId of successPeerIds) {
      this.setPeerLinkedCommunityId(peerId, communityId);
    }
    this.refreshFullAfterMutation(communityId, generation);
  }

  togglePeerLinkRequestApproval(options) {
    return this.enqueueCommunityMutation(options.communityId, (generation) => {
      return this.togglePeerLinkRequestApprovalNow(options, generation);
    });
  }

  async togglePeerLinkRequestApprovalNow(options, generation) {
    const {communityId, peerId, reject = false} = options;
    return this.applyPeerLinkRequestApproval({
      communityId,
      reject,
      generation,
      getRequests: (snapshot) => snapshot.requests.filter((request) => {
        return this.appPeersManager.getPeerId(request.peer) === peerId;
      }),
      getSuccessPeerIds: () => [peerId],
      updatePendingState: () => {
        this.removePeerLinkRequest(communityId, peerId);
      },
      invoke: () => this.apiManager.invokeApi('communities.togglePeerLinkRequestApproval', {
        reject: reject || undefined,
        community: this.appChatsManager.getChannelInput(communityId),
        peer: this.appPeersManager.getInputPeerById(peerId)
      })
    });
  }

  toggleAllPeerLinkRequestApproval(communityId, reject = false) {
    return this.enqueueCommunityMutation(communityId, (generation) => {
      return this.toggleAllPeerLinkRequestApprovalNow(communityId, reject, generation);
    });
  }

  async toggleAllPeerLinkRequestApprovalNow(communityId, reject, generation) {
    return this.applyPeerLinkRequestApproval({
      communityId,
      reject,
      generation,
      getRequests: (snapshot) => snapshot.requests,
      getSuccessPeerIds: (snapshot) => {
        return ((snapshot === null || snapshot === void 0 ? void 0 : snapshot.requests) || []).map((request) => {
          return this.appPeersManager.getPeerId(request.peer);
        });
      },
      updatePendingState: (state) => {
        if(!state) {
          return;
        }
        state.requests = [];
        state.totalCount = 0;
        state.nextOffset = undefined;
        this.setPendingRequestsCount(communityId, 0);
      },
      invoke: () => this.apiManager.invokeApi('communities.toggleAllPeerLinkRequestApproval', {
        reject: reject || undefined,
        community: this.appChatsManager.getChannelInput(communityId)
      })
    });
  }
}
