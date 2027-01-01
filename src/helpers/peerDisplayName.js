import backend from '@backend';

export function getUserFullName(user) {
  return [backend.model.peer.firstName(user), backend.model.peer.lastName(user)].filter(Boolean).join(' ').trim();
}

export function getPeerDisplayName(peer, {fallback = '', includeUsername = true} = {}) {
  if(!peer) {
    return fallback;
  }
  const username = includeUsername && typeof peer.username === 'string' ? peer.username.trim() : '';
  if(backend.model.peer.isUser(peer) || (!peer.title && (backend.model.peer.firstName(peer) || backend.model.peer.lastName(peer)))) {
    return getUserFullName(peer) || username || fallback;
  }
  const title = typeof peer.title === 'string' ? peer.title.trim() : '';
  return title || getUserFullName(peer) || username || fallback;
}
