import {defineDomainContract, command, peek, query, subscribe} from './declare';

export const communitiesContract = defineDomainContract({
  domain: 'communities',
  methods: {
    canEditCommunity: query({feature: 'communities'}),
    canManageLinkedPeers: query({feature: 'communities'}),
    createCommunity: command({feature: 'communities'}),
    editDefaultBannedRightsMode: command({feature: 'communities'}),
    getBotsToAdd: query({feature: 'communities'}),
    getChatsToAdd: query({feature: 'communities'}),
    getJoinedCommunities: query({feature: 'communities'}),
    getParticipantCandidates: query({feature: 'communities'}),
    getParticipantJoinedChats: query({feature: 'communities', returns: 'ParticipantJoinedChats'}),
    getPeerLinkedCommunityId: query({feature: 'communities'}),
    getPeerLinkRequests: query({feature: 'communities', params: ['{communityId, cursor?, limit?}'], returns: 'CommunityPeerLinkRequestsPage'}),
    getPeersLimit: query({feature: 'communities'}),
    hasRights: query({feature: 'communities'}),
    isCommunityMuted: query({feature: 'communities'}),
    markCommunityRead: command({feature: 'communities'}),
    muteCommunity: command({feature: 'communities'}),
    peekAllCommunityDialogs: peek({feature: 'communities'}),
    peekAllCommunityFull: peek({feature: 'communities'}),
    peekAllCommunityPeerLinkRequests: peek({feature: 'communities'}),
    peekCommunityDialog: peek({feature: 'communities'}),
    peekCommunityFull: peek({feature: 'communities'}),
    peekCommunityPeerLinkRequests: peek({feature: 'communities'}),
    reloadCommunity: command({feature: 'communities'}),
    subscribeCommunityDialogs: subscribe({feature: 'communities'}),
    subscribeCommunityFull: subscribe({feature: 'communities'}),
    subscribeCommunityPeerLinkRequests: subscribe({feature: 'communities'}),
    toggleAllPeerLinkRequestApproval: command({feature: 'communities'}),
    toggleCollapsedInDialogs: command({feature: 'communities'}),
    toggleCommunityPin: command({feature: 'communities'}),
    toggleParticipantBanned: command({feature: 'communities'}),
    togglePeerLink: command({feature: 'communities'}),
    togglePeerLinkRequestApproval: command({feature: 'communities'})
  }
});
