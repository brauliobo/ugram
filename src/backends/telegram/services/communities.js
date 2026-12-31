import {createManagerService} from '../transport';

export const communitiesBindings = Object.freeze({
  canEditCommunity: ['appCommunitiesManager', 'canEditCommunity'],
  canManageLinkedPeers: ['appCommunitiesManager', 'canManageLinkedPeers'],
  createCommunity: ['appCommunitiesManager', 'createCommunity'],
  editDefaultBannedRightsMode: ['appCommunitiesManager', 'editDefaultBannedRightsMode'],
  getJoinedCommunities: ['appCommunitiesManager', 'getJoinedCommunities'],
  getParticipantJoinedChats: ['appCommunitiesManager', 'getParticipantJoinedChats'],
  getPeerLinkedCommunityId: ['appCommunitiesManager', 'getPeerLinkedCommunityId'],
  getPeersLimit: ['appCommunitiesManager', 'getPeersLimit'],
  hasRights: ['appCommunitiesManager', 'hasRights'],
  isCommunityMuted: ['appCommunitiesManager', 'isCommunityMuted'],
  markCommunityRead: ['appCommunitiesManager', 'markCommunityRead'],
  muteCommunity: ['appCommunitiesManager', 'muteCommunity'],
  reloadCommunity: ['appCommunitiesManager', 'reloadCommunity'],
  toggleCollapsedInDialogs: ['appCommunitiesManager', 'toggleCollapsedInDialogs'],
  toggleCommunityPin: ['appCommunitiesManager', 'toggleCommunityPin'],
  toggleParticipantBanned: ['appCommunitiesManager', 'toggleParticipantBanned'],
  togglePeerLink: ['appCommunitiesManager', 'togglePeerLink']
});

export function createCommunitiesService(context) {
  return createManagerService(communitiesBindings, context);
}
