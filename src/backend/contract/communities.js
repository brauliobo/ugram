import {defineDomainContract, command, peek, query, subscribe} from './declare';

export const communitiesContract = defineDomainContract({
  domain: 'communities',
  methods: {
    canEdit: query({feature: 'communities', params: ['peerId'], returns: 'boolean'}),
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
    can: query({feature: 'communities', params: ['peerId', 'right'], returns: 'boolean'}),
    isCommunityMuted: query({feature: 'communities'}),
    markCommunityRead: command({feature: 'communities'}),
    muteCommunity: command({feature: 'communities'}),
    peekAllCommunityDialogs: peek({feature: 'communities'}),
    peekAllCommunityFull: peek({feature: 'communities'}),
    peekAllCommunityPeerLinkRequests: peek({feature: 'communities'}),
    peekCommunityDialog: peek({feature: 'communities'}),
    peekCommunityFull: peek({feature: 'communities'}),
    peekCommunityPeerLinkRequests: peek({feature: 'communities'}),
    get: query({feature: 'communities', params: ['peerId', '{force?}?'], returns: 'Peer | undefined'}),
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
