import backend from '@backend';

export function getUserFullName(user) {
  return [user?.first_name, user?.last_name].filter(Boolean).join(' ').trim();
}

export function getPeerDisplayName(peer, {fallback = '', includeUsername = true} = {}) {
  if(!peer) {
    return fallback;
  }
  const username = includeUsername && typeof peer.username === 'string' ? peer.username.trim() : '';
  if(backend.model.peer.isUser(peer) || (!peer.title && (peer.first_name || peer.last_name))) {
    return getUserFullName(peer) || username || fallback;
  }
  const title = typeof peer.title === 'string' ? peer.title.trim() : '';
  return title || getUserFullName(peer) || username || fallback;
}
