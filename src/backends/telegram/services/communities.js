import {createManagerService, getTelegramProxy, subscribeTelegramMirror} from '../transport';

export const communitiesBindings = Object.freeze({
  canEditCommunity: ['appCommunitiesManager', 'canEditCommunity'],
  canManageLinkedPeers: ['appCommunitiesManager', 'canManageLinkedPeers'],
  createCommunity: ['appCommunitiesManager', 'createCommunity'],
  editDefaultBannedRightsMode: ['appCommunitiesManager', 'editDefaultBannedRightsMode'],
  getBotsToAdd: ['appCommunitiesManager', 'getBotsToAdd'],
  getChatsToAdd: ['appCommunitiesManager', 'getChatsToAdd'],
  getJoinedCommunities: ['appCommunitiesManager', 'getJoinedCommunities'],
  getParticipantJoinedChats: ['appCommunitiesManager', 'getParticipantJoinedChats'],
  getPeerLinkRequests: ['appCommunitiesManager', 'getPeerLinkRequests'],
  getPeerLinkedCommunityId: ['appCommunitiesManager', 'getPeerLinkedCommunityId'],
  getPeersLimit: ['appCommunitiesManager', 'getPeersLimit'],
  hasRights: ['appCommunitiesManager', 'hasRights'],
  isCommunityMuted: ['appCommunitiesManager', 'isCommunityMuted'],
  markCommunityRead: ['appCommunitiesManager', 'markCommunityRead'],
  muteCommunity: ['appCommunitiesManager', 'muteCommunity'],
  reloadCommunity: ['appCommunitiesManager', 'reloadCommunity'],
  toggleAllPeerLinkRequestApproval: ['appCommunitiesManager', 'toggleAllPeerLinkRequestApproval'],
  toggleCollapsedInDialogs: ['appCommunitiesManager', 'toggleCollapsedInDialogs'],
  toggleCommunityPin: ['appCommunitiesManager', 'toggleCommunityPin'],
  toggleParticipantBanned: ['appCommunitiesManager', 'toggleParticipantBanned'],
  togglePeerLink: ['appCommunitiesManager', 'togglePeerLink'],
  togglePeerLinkRequestApproval: ['appCommunitiesManager', 'togglePeerLinkRequestApproval']
});

export function createCommunitiesService(context) {
  const service = createManagerService(communitiesBindings, context);
  return Object.assign(service, {
    peekAllCommunityDialogs: () => getTelegramProxy()?.mirrors?.communityDialogs || {},
    peekAllCommunityFull: () => getTelegramProxy()?.mirrors?.communityFull || {},
    peekAllCommunityPeerLinkRequests: () => getTelegramProxy()?.mirrors?.communityPeerLinkRequests || {},
    peekCommunityDialog: (communityId) => getTelegramProxy()?.getCommunityDialog(communityId),
    peekCommunityFull: (communityId) => getTelegramProxy()?.getCommunityFull(communityId),
    peekCommunityPeerLinkRequests: (communityId) => getTelegramProxy()?.getCommunityPeerLinkRequests(communityId),
    subscribeCommunityDialogs: (listener) => subscribeTelegramMirror('communityDialogs', listener),
    subscribeCommunityFull: (listener) => subscribeTelegramMirror('communityFull', listener),
    subscribeCommunityPeerLinkRequests: (listener) => subscribeTelegramMirror('communityPeerLinkRequests', listener)
  });
}
