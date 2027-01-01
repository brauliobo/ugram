import backend from '@backend';
import {displayName, fullName} from '@/host/displayName';

export function getUserFullName(user) {
  return fullName(backend.model.peer.firstName(user), backend.model.peer.lastName(user));
}

export function getPeerDisplayNameById(peerId) {
  return getPeerDisplayName(backend.peers.peek(peerId));
}

export function getPeerDisplayName(peer, {fallback = '', includeUsername = true} = {}) {
  if(!peer) {
    return fallback;
  }
  return displayName({
    title: backend.model.peer.isUser(peer) ? undefined : peer.title,
    name: getUserFullName(peer),
    username: includeUsername && peer.username,
    fallback
  });
}
