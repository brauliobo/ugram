export const communitiesContract = Object.freeze({
  domain: 'communities',
  capability: 'communities',
  methods: Object.freeze([
    'canEditCommunity',
    'canManageLinkedPeers',
    'createCommunity',
    'editDefaultBannedRightsMode',
    'getJoinedCommunities',
    'getParticipantJoinedChats',
    'getPeerLinkedCommunityId',
    'getPeersLimit',
    'hasRights',
    'isCommunityMuted',
    'markCommunityRead',
    'muteCommunity',
    'reloadCommunity',
    'toggleCollapsedInDialogs',
    'toggleCommunityPin',
    'toggleParticipantBanned',
    'togglePeerLink'
  ])
});
