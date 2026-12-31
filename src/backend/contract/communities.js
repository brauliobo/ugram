export const communitiesContract = Object.freeze({
  domain: 'communities',
  capability: 'communities',
  methods: Object.freeze([
    'canEditCommunity',
    'canManageLinkedPeers',
    'createCommunity',
    'editDefaultBannedRightsMode',
    'getBotsToAdd',
    'getChatsToAdd',
    'getJoinedCommunities',
    'getParticipantJoinedChats',
    'getPeerLinkRequests',
    'getPeerLinkedCommunityId',
    'getPeersLimit',
    'hasRights',
    'isCommunityMuted',
    'markCommunityRead',
    'muteCommunity',
    'reloadCommunity',
    'subscribeCommunityDialogs',
    'subscribeCommunityFull',
    'subscribeCommunityPeerLinkRequests',
    'toggleAllPeerLinkRequestApproval',
    'toggleCollapsedInDialogs',
    'toggleCommunityPin',
    'toggleParticipantBanned',
    'togglePeerLink',
    'togglePeerLinkRequestApproval'
  ]),
  peeks: Object.freeze([
    'peekAllCommunityDialogs',
    'peekAllCommunityFull',
    'peekAllCommunityPeerLinkRequests',
    'peekCommunityDialog',
    'peekCommunityFull',
    'peekCommunityPeerLinkRequests'
  ])
});
