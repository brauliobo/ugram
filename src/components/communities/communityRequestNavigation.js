import backend from '@backend';

export function isCommunityRequestPrivate(request) {
  const peerId = backend.model.peer.peerId(request.peer);
  const peer = backend.peers.peekPeer(peerId);
  const isChannel = backend.model.peer.isChannel(peer);
  const isForbidden = backend.model.peer.isForbidden(peer);
  const isActiveChannel = isChannel && !isForbidden;
  const hasPublicUsername = isActiveChannel && (!!peer.username ||
    !!peer.usernames?.some((username) => backend.model.peer.isUsernameActive(username)));
  return (isChannel && isForbidden) ||
    (isActiveChannel &&
      !backend.model.peer.isCommunityRequestVisible(request) &&
      backend.model.peer.isLeft(peer) &&
      !hasPublicUsername);
}

export function getCommunityRequestOpenPeerId(request) {
  const peerId = backend.model.peer.peerId(request.peer);
  const requestedBy = backend.model.peer.requestedByPeerId(request);
  const requester = backend.peers.peekPeer(requestedBy);
  return isCommunityRequestPrivate(request) && requester ?
    requestedBy :
    peerId;
}
