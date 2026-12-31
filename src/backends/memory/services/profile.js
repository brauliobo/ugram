import {buildService} from './helpers';

export function createMemoryProfileService(store, _events, context) {
  const getProfileByPeerId = (peerId) => store.fullPeers.get(Number(peerId));

  return buildService('profile', context, {
    getProfile: (userId) => store.fullPeers.get(Number(userId)),
    getProfileByPeerId,
    getCachedFullUser: (userId) => store.fullPeers.get(Number(userId)),
    getCachedFullChat: (chatId) => store.fullPeers.get(-Math.abs(Number(chatId))),
    getCachedProfileByPeerId: getProfileByPeerId,
    getChatFull: (chatId) => store.fullPeers.get(-Math.abs(Number(chatId))),
    getChannelFull: (channelId) => store.fullPeers.get(-Math.abs(Number(channelId))),
    getPeerTypings: (peerId) => store.typingsByPeer.get(peerId) ?? [],
    isCachedUserBlocked: (userId) => Boolean(store.fullPeers.get(Number(userId))?.flags?.blocked),
    loadAvatar: (peerId) => store.getPeer(peerId)?.avatar?.url ?? null,
    loadAvatarCached: (peerId) => store.getPeer(peerId)?.avatar?.url ?? null,
    downloadAvatar: (peerId) => store.getPeer(peerId)?.avatar?.url ?? null
  }, {
    peekAvatarURL: (peerId) => store.getPeer(peerId)?.avatar?.url,
    peekFullPeer: (peerId) => getProfileByPeerId(peerId),
    peekIsAvatarCached: (peerId) => Boolean(store.getPeer(peerId)?.avatar?.url)
  });
}
