import makeError from '@helpers/makeError';
import Modes from '@config/modes';
import {getCommunityAddMode, rightsWithCommunityAddMode} from '@appManagers/utils/communities/communityAddMode';
import isCommunityAdminCandidate from '@appManagers/utils/communities/isAdminCandidate';

export class CommunitiesParticipantsAndAdminMixin {
  toggleParticipantBanned(options) {
    return this.enqueueCommunityMutation(options.communityId, (generation) => {
      return this.toggleParticipantBannedNow(options, generation);
    });
  }

  async toggleParticipantBannedNow(options, generation) {
    const communityId = options.communityId.toChatId();
    const fullCommunitySnapshot = this.getCachedFullCommunity(communityId);
    const kickedCountSnapshot = fullCommunitySnapshot === null || fullCommunitySnapshot === void 0 ? void 0 : fullCommunitySnapshot.kicked_count;
    const kickedCountBaseline = kickedCountSnapshot !== null && kickedCountSnapshot !== void 0 ? kickedCountSnapshot : 0;
    const nextKickedCount = Math.max(0, kickedCountBaseline + (options.unban ? -1 : 1));
    const setKickedCount = (expected, value) => {
      const fullCommunity = this.getCachedFullCommunity(communityId);
      if(!fullCommunity ||
        fullCommunity !== fullCommunitySnapshot ||
        fullCommunity.kicked_count !== expected) {
        return false;
      }
      if(value === undefined) {
        delete fullCommunity.kicked_count;
      } else {
        fullCommunity.kicked_count = value;
      }
      this.touchCachedFullCommunity(communityId);
      return true;
    };
    const optimisticallyChanged = kickedCountSnapshot !== nextKickedCount &&
      setKickedCount(kickedCountSnapshot, nextKickedCount);
    const kickedCountMutation = {
      baseline: kickedCountBaseline,
      expected: nextKickedCount
    };
    if(optimisticallyChanged) {
      this.kickedCountMutations.set(communityId, kickedCountMutation);
    }
    try {
      await this.apiManager.invokeApi('communities.toggleParticipantBanned', {
        unban: options.unban || undefined,
        community: this.appChatsManager.getChannelInput(communityId),
        participant: this.appPeersManager.getInputPeerById(options.participantId)
      });
    } catch(error) {
      if(this.kickedCountMutations.get(communityId) === kickedCountMutation) {
        this.kickedCountMutations.delete(communityId);
      }
      if(optimisticallyChanged) {
        setKickedCount(nextKickedCount, kickedCountSnapshot);
      }
      throw error;
    }
    if(!this.isCommunityDataCurrent(communityId, generation)) {
      return;
    }
    setKickedCount(kickedCountSnapshot, nextKickedCount);
    this.refreshFullAfterMutation(communityId, generation);
  }

  async getParticipantJoinedChats(options) {
    const result = await this.apiManager.invokeApi('communities.getParticipantJoinedChats', {
      community: this.appChatsManager.getChannelInput(options.communityId),
      participant: this.appPeersManager.getInputPeerById(options.participantId)
    });
    this.appPeersManager.saveApiPeers(result);
    return result;
  }

  async getParticipantCandidates(options) {
    var _a;
    const query = ((_a = options.query) === null || _a === void 0 ? void 0 : _a.trim()) || '';
    const offset = options.offset || {contacts: 0, recent: 0};
    const limit = options.limit || 50;
    const kind = options.kind || 'admin';
    const filterCandidates = (peerIds) => {
      const seen = new Set();
      return peerIds.filter((peerId) => {
        const user = (peerId === null || peerId === void 0 ? void 0 : peerId.isUser()) ?
          this.appUsersManager.getUser(peerId.toUserId()) :
          undefined;
        if(!(peerId === null || peerId === void 0 ? void 0 : peerId.isUser()) ||
          peerId === this.rootScope.myId ||
          seen.has(peerId) ||
          !user ||
          user._ !== 'user' ||
          user.pFlags.deleted ||
          (kind === 'admin' && !isCommunityAdminCandidate(user))) {
          return false;
        }
        seen.add(peerId);
        return true;
      });
    };
    if(query) {
      const [localContactsResult, remoteContactsResult] = await Promise.allSettled([
        this.appUsersManager.getContacts(query),
        this.appUsersManager.searchContacts(query, offset.contacts + limit)
      ]);
      if(localContactsResult.status === 'rejected' &&
        remoteContactsResult.status === 'rejected') {
        throw localContactsResult.reason;
      }
      const contactPeerIds = [
        ...(localContactsResult.status === 'fulfilled' ?
          localContactsResult.value.map((userId) => userId.toPeerId(false)) :
          []),
        ...(remoteContactsResult.status === 'fulfilled' ?
          remoteContactsResult.value.my_results.concat(remoteContactsResult.value.results) :
          [])
      ].filter((peerId) => peerId.isUser());
      const participantIds = filterCandidates(contactPeerIds)
        .slice(offset.contacts, offset.contacts + limit);
      const nextContactsOffset = offset.contacts + participantIds.length;
      return {
        participantIds,
        nextOffset: {
          contacts: nextContactsOffset,
          recent: 0
        },
        isEnd: participantIds.length < limit
      };
    }
    // Communities do not have a regular member list. Official clients offer
    // contacts as administrator candidates instead.
    const candidates = filterCandidates((await this.appUsersManager.getContacts()).map((userId) => userId.toPeerId(false)));
    const participantIds = candidates.slice(offset.contacts, offset.contacts + limit);
    const nextContactsOffset = offset.contacts + participantIds.length;
    return {
      participantIds,
      nextOffset: {
        contacts: nextContactsOffset,
        recent: 0
      },
      isEnd: nextContactsOffset >= candidates.length
    };
  }

  async getChatsToAdd() {
    const chats = await this.appChatsManager.getAdminedPublicChannels({
      for_community_peer: true
    });
    const isLocalCandidate = (chat) => {
      return chat._ === 'channel' &&
        !!chat.pFlags.creator &&
        !!chat.pFlags.megagroup &&
        !chat.pFlags.monoforum &&
        !chat.linked_community_id;
    };
    const candidates = new Map();
    for(const chat of Object.values(this.appChatsManager.getChats())) {
      if(isLocalCandidate(chat)) {
        candidates.set(chat.id.toChatId(), chat);
      }
    }
    for(const chat of chats) {
      if(chat._ === 'channel') {
        candidates.set(chat.id.toChatId(), chat);
      }
    }
    return [...candidates.values()];
  }

  async getBotsToAdd() {
    const users = await this.appBotsManager.getAdminedBots();
    return users.filter((user) => {
      return user._ === 'user' &&
        !!user.pFlags.bot &&
        !user.linked_community_id;
    });
  }

  async getPeersLimit(isBot = false) {
    var _a;
    const appConfig = await this.apiManager.getAppConfig();
    return (_a = (isBot ?
      appConfig.community_bot_peers_limit :
      appConfig.community_peers_limit)) !== null && _a !== void 0 ? _a : (Modes.test ? 10 : 100);
  }

  editDefaultBannedRightsMode(communityId, mode) {
    const community = this.appChatsManager.getChat(communityId);
    if((community === null || community === void 0 ? void 0 : community._) !== 'community') {
      return Promise.reject(makeError('CHANNEL_INVALID'));
    }
    const current = community.default_banned_rights;
    if(getCommunityAddMode(current) === mode) {
      return Promise.resolve();
    }
    return this.appChatsManager.editChatDefaultBannedRights(communityId, rightsWithCommunityAddMode(mode, current));
  }

  handleAdminEdited({communityId, previousParticipant, participant}) {
    communityId = communityId.toChatId();
    const isAdmin = (value) => typeof (value) === 'object' && (value._ === 'channelParticipantAdmin' ||
      value._ === 'channelParticipantCreator');
    const previousIsAdmin = isAdmin(previousParticipant);
    const nextIsAdmin = isAdmin(participant);
    const fullCommunity = this.getCachedFullCommunity(communityId);
    if(previousIsAdmin === nextIsAdmin ||
      (fullCommunity === null || fullCommunity === void 0 ? void 0 : fullCommunity.admins_count) === undefined) {
      return;
    }
    fullCommunity.admins_count = Math.max(0, fullCommunity.admins_count + (nextIsAdmin ? 1 : -1));
    this.touchCachedFullCommunity(communityId);
  }

  processCommunityServiceMessage(message) {
    var _a;
    if((message === null || message === void 0 ? void 0 : message._) !== 'messageService' ||
      ((_a = message.action) === null || _a === void 0 ? void 0 : _a._) !== 'messageActionChangeCommunity') {
      return;
    }
    const oldCommunityId = this.getPeerLinkedCommunityId(message.peerId);
    const communityId = message.action.community_id;
    const newCommunityId = communityId &&
      communityId !== '0' &&
      communityId !== 0 ?
      communityId.toChatId() :
      undefined;
    if(String(oldCommunityId || '') === String(newCommunityId || '')) {
      return;
    }
    this.setPeerLinkedCommunityId(message.peerId, newCommunityId);
    if(oldCommunityId) {
      this.recomputeCommunityDialog(oldCommunityId);
      this.refreshFullAfterMutation(oldCommunityId, this.getCommunityDataGeneration(oldCommunityId));
    }
    if(newCommunityId) {
      this.recomputeCommunityDialog(newCommunityId);
      this.refreshFullAfterMutation(newCommunityId, this.getCommunityDataGeneration(newCommunityId));
    }
  }

  handleCommunityUpdate(communityId) {
    communityId = communityId.toChatId();
    const community = this.appChatsManager.getChat(communityId);
    const unavailable = (community === null || community === void 0 ? void 0 : community._) === 'communityForbidden' ||
      ((community === null || community === void 0 ? void 0 : community._) === 'community' && !!community.pFlags.left);
    if(unavailable) {
      const refreshPending = this.joinedCommunitiesRefresh.isPending(undefined);
      this.teardownCommunityState(communityId);
      if(refreshPending) {
        this.refreshJoinedCommunities(true);
      }
    } else if(this.evictedCommunityIds.has(communityId)) {
      this.invalidateJoinedCommunitiesFetch();
      this.joinedCommunityIds = null;
      this.joinedCommunitiesAuthoritative = false;
      this.appStateManager.pushToState('joinedCommunityIds', null);
      this.refreshJoinedCommunities(true);
    } else {
      this.noteObservedJoinedCommunity(communityId);
    }
    if(!unavailable) {
      this.syncNeededCommunities();
      this.recomputeCommunityDialog(communityId);
    }
  }
}
