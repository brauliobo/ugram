import backend from '@backend';

export function canForwardMessage(message) {
  if(!message) return false;
  const peerId = backend.model.message.peerId(message);
  const fullPeer = peerId.isUser() ? backend.profile.peekFull(peerId) : undefined;
  return backend.model.message.canForward(message, backend.peers.peek(peerId), fullPeer);
}

export function canDeleteMessage(message) {
  return !!message && backend.model.message.canDelete(message, backend.peers.peek(backend.model.message.peerId(message)));
}
