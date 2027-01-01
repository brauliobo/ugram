import {buildService} from './helpers';

export function createMemoryProfileService(store, _events, context) {
  const peekFull = (peerId) => store.fullPeers.get(Number(peerId));

  return buildService('profile', context, {
    getFull: ({peerId} = {}) => peekFull(peerId),
    loadAvatar: (peerId) => store.getPeer(peerId)?.avatar?.url ?? null,
    loadAvatarCached: (peerId) => store.getPeer(peerId)?.avatar?.url ?? null,
    downloadAvatar: ({peerId}) => store.getPeer(peerId)?.avatar?.url ?? null
  }, {
    peekAvatarURL: (peerId) => store.getPeer(peerId)?.avatar?.url,
    peekFull,
    peekIsAvatarCached: (peerId) => Boolean(store.getPeer(peerId)?.avatar?.url)
  });
}
