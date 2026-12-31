import backend from '@backend';

const DELETED_OR_UNAVAILABLE_ERROR_TYPES = new Set([
  'USER_ID_INVALID',
  'PEER_ID_INVALID',
  'CHANNEL_PRIVATE',
  'CHANNEL_INVALID',
  'CHAT_ID_INVALID',
  'USER_DEACTIVATED',
  'USER_DEACTIVATED_BAN',
  'INPUT_USER_DEACTIVATED'
]);

export function getApiErrorType(error) {
  if(!error) return '';
  if(typeof error === 'string') return error;
  if(typeof error.type === 'string' && error.type) return error.type;
  if(typeof error.message === 'string' && error.message) return error.message;
  return '';
}

export function isDeletedOrUnavailableError(error) {
  const type = getApiErrorType(error);
  return !!type && DELETED_OR_UNAVAILABLE_ERROR_TYPES.has(type);
}

export function isDeletedOrEmptyPeer(peer, accountBackend = backend) {
  if(!peer) return false;
  return accountBackend.model.peer.isEmptyUser(peer) ||
    accountBackend.model.peer.isEmptyChat(peer) ||
    accountBackend.model.peer.isForbiddenChat(peer) ||
    accountBackend.model.peer.isDeleted(peer);
}

export function isDeletedUserPeer(peer, accountBackend = backend) {
  if(!peer) return false;
  return accountBackend.model.peer.isEmptyUser(peer) ||
    accountBackend.model.peer.isDeleted(peer);
}
