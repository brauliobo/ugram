import {createManagerService, requireTelegramProxy, subscribeTelegramMirror} from '../transport';
import {toTelegramRight} from '../rights';

export const communitiesBindings = Object.freeze({
  canEditCommunity: ['appCommunitiesManager', 'canEditCommunity'],
  canManageLinkedPeers: ['appCommunitiesManager', 'canManageLinkedPeers'],
  createCommunity: ['appCommunitiesManager', 'createCommunity'],
  editDefaultBannedRightsMode: ['appCommunitiesManager', 'editDefaultBannedRightsMode'],
  getBotsToAdd: ['appCommunitiesManager', 'getBotsToAdd'],
  getChatsToAdd: ['appCommunitiesManager', 'getChatsToAdd'],
  getJoinedCommunities: ['appCommunitiesManager', 'getJoinedCommunities'],
  getParticipantCandidates: ['appCommunitiesManager', 'getParticipantCandidates'],
  getParticipantJoinedChats: ['appCommunitiesManager', 'getParticipantJoinedChats'],
  getPeerLinkRequests: ['appCommunitiesManager', 'getPeerLinkRequests'],
  getPeerLinkedCommunityId: ['appCommunitiesManager', 'getPeerLinkedCommunityId'],
  getPeersLimit: ['appCommunitiesManager', 'getPeersLimit'],
  hasRights: ['appCommunitiesManager', 'hasRights', (communityId, permission) => [communityId, toTelegramRight(permission)]],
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
  const rawGetPeerLinkRequests = service.getPeerLinkRequests;
  return Object.assign(service, {
    getPeerLinkRequests: async({communityId, cursor, limit} = {}) => {
      const result = await rawGetPeerLinkRequests({communityId, offset: cursor, limit});
      return {
        items: Array.isArray(result?.requests) ? result.requests : [],
        total: result?.total_count ?? 0,
        nextCursor: result?.next_offset || undefined
      };
    },
    peekAllCommunityDialogs: () => requireTelegramProxy('communities.peekAllCommunityDialogs').mirrors.communityDialogs,
    peekAllCommunityFull: () => requireTelegramProxy('communities.peekAllCommunityFull').mirrors.communityFull,
    peekAllCommunityPeerLinkRequests: () =>
      requireTelegramProxy('communities.peekAllCommunityPeerLinkRequests').mirrors.communityPeerLinkRequests,
    peekCommunityDialog: (communityId) => requireTelegramProxy('communities.peekCommunityDialog').getCommunityDialog(communityId),
    peekCommunityFull: (communityId) => requireTelegramProxy('communities.peekCommunityFull').getCommunityFull(communityId),
    peekCommunityPeerLinkRequests: (communityId) =>
      requireTelegramProxy('communities.peekCommunityPeerLinkRequests').getCommunityPeerLinkRequests(communityId),
    subscribeCommunityDialogs: (listener) => subscribeTelegramMirror('communityDialogs', listener),
    subscribeCommunityFull: (listener) => subscribeTelegramMirror('communityFull', listener),
    subscribeCommunityPeerLinkRequests: (listener) => subscribeTelegramMirror('communityPeerLinkRequests', listener)
  });
}
