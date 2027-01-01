import {createManagerService} from '../transport';

export const channelsBindings = Object.freeze({
  getAdsEnabled: ['appChatsManager', 'getAdsEnabled', (peerId) => [peerId.toChatId()]],
  setAdsEnabled: ['appChatsManager', 'restrictSponsoredMessages', (peerId, enabled) => [peerId.toChatId(), !enabled]],
  convertToBroadcastGroup: ['appChatsManager', 'convertToGigagroup', (peerId) => [peerId.toChatId()]],
  create: ['appChatsManager', 'createChannel', ({geoPoint, ...rest}) => [geoPoint !== undefined ? {...rest, geo_point: geoPoint} : rest]],
  getRecommendations: ['appChatsManager', 'getChannelRecommendations', (peerId) => [peerId?.toChatId()]],
  getDiscussionCandidates: ['appChatsManager', 'getGroupsForDiscussion'],
  getInactive: ['appChatsManager', 'getInactiveChannels'],
  getSendAsPeers: ['appChatsManager', 'getSendAs', (peerId, forPaidReactions) => [peerId.toChatId(), forPaidReactions]],
  getSponsoredPeers: ['appChatsManager', 'getSponsoredPeers'],
  join: ['appChatsManager', 'joinChannel', (peerId) => [peerId.toChatId()]],
  makePrivate: ['appChatsManager', 'makeChannelPrivate', (peerId) => [peerId.toChatId()]],
  setDiscussionGroup: ['appChatsManager', 'setDiscussionGroup', (peerId, groupPeerId) => [peerId.toChatId(), groupPeerId?.toChatId()]],
  setDefaultSendAs: ['appMessagesManager', 'saveDefaultSendAs']
});

export function createChannelsService(context) {
  return createManagerService(channelsBindings, context);
}
