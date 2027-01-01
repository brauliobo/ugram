import {createManagerService, requireTelegramProxy, subscribeTelegramMirror} from '../transport';
import {toTelegramRight} from '../rights';

let subscribedRequestsProxy = null;
let cachedRawRequestsMap = null;
let cachedNormalizedRequests = {};

function normalizePeerLinkRequestsEntry(entry) {
  return entry && {
    loaded: entry.loaded,
    items: entry.requests,
    total: entry.totalCount,
    nextCursor: entry.nextOffset || undefined
  };
}

function rebuildRequestsCache(rawMap) {
  const result = {};
  for(const [communityId, entry] of Object.entries(rawMap)) {
    result[communityId] = normalizePeerLinkRequestsEntry(entry);
  }
  cachedRawRequestsMap = rawMap;
  cachedNormalizedRequests = result;
}

function ensureRequestsMirrorSynced(operation) {
  const proxy = requireTelegramProxy(operation);
  const rawMap = proxy.mirrors.communityPeerLinkRequests;
  if(subscribedRequestsProxy !== proxy) {
    subscribedRequestsProxy = proxy;
    rebuildRequestsCache(rawMap);
    subscribeTelegramMirror('communityPeerLinkRequests', ({key} = {}) => {
      if(subscribedRequestsProxy !== proxy) {
        return;
      }
      const currentMap = proxy.mirrors.communityPeerLinkRequests;
      if(key && currentMap === cachedRawRequestsMap) {
        const chatId = '' + key.toChatId();
        const entry = currentMap[chatId];
        if(entry === undefined) {
          if(chatId in cachedNormalizedRequests) {
            const next = {...cachedNormalizedRequests};
            delete next[chatId];
            cachedNormalizedRequests = next;
          }
        } else {
          cachedNormalizedRequests = {
            ...cachedNormalizedRequests,
            [chatId]: normalizePeerLinkRequestsEntry(entry)
          };
        }
      } else {
        rebuildRequestsCache(currentMap);
      }
    });
    return cachedNormalizedRequests;
  }
  if(cachedRawRequestsMap !== rawMap) {
    rebuildRequestsCache(rawMap);
  }
  return cachedNormalizedRequests;
}

export const communitiesBindings = Object.freeze({
  canEditCommunity: ['appCommunitiesManager', 'canEditCommunity'],
  canManageLinkedPeers: ['appCommunitiesManager', 'canManageLinkedPeers'],
  createCommunity: ['appCommunitiesManager', 'createCommunity'],
  editDefaultBannedRightsMode: ['appCommunitiesManager', 'editDefaultBannedRightsMode'],
  getBotsToAdd: ['appCommunitiesManager', 'getBotsToAdd'],
  getChatsToAdd: ['appCommunitiesManager', 'getChatsToAdd'],
  getJoinedCommunities: ['appCommunitiesManager', 'getJoinedCommunities'],
  getParticipantCandidates: ['appCommunitiesManager', 'getParticipantCandidates'],
  getParticipantJoinedChats: [
    'appCommunitiesManager',
    'getParticipantJoinedChats',
    undefined,
    (result) => ({
      chats: result.chats,
      creatorChatIds: result.creator_chat_ids
    })
  ],
  getPeerLinkRequests: [
    'appCommunitiesManager',
    'getPeerLinkRequests',
    ({communityId, cursor, limit}) => [{communityId, offset: cursor, limit}],
    (result) => ({
      items: result.requests,
      total: result.total_count,
      nextCursor: result.next_offset || undefined
    })
  ],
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
  return Object.assign(service, {
    peekAllCommunityDialogs: () => requireTelegramProxy('communities.peekAllCommunityDialogs').mirrors.communityDialogs,
    peekAllCommunityFull: () => requireTelegramProxy('communities.peekAllCommunityFull').mirrors.communityFull,
    peekAllCommunityPeerLinkRequests: () =>
      ensureRequestsMirrorSynced('communities.peekAllCommunityPeerLinkRequests'),
    peekCommunityDialog: (communityId) => requireTelegramProxy('communities.peekCommunityDialog').getCommunityDialog(communityId),
    peekCommunityFull: (communityId) => requireTelegramProxy('communities.peekCommunityFull').getCommunityFull(communityId),
    peekCommunityPeerLinkRequests: (communityId) =>
      ensureRequestsMirrorSynced('communities.peekCommunityPeerLinkRequests')[communityId],
    subscribeCommunityDialogs: (listener) => subscribeTelegramMirror('communityDialogs', listener),
    subscribeCommunityFull: (listener) => subscribeTelegramMirror('communityFull', listener),
    subscribeCommunityPeerLinkRequests: (listener) => subscribeTelegramMirror('communityPeerLinkRequests', listener)
  });
}
