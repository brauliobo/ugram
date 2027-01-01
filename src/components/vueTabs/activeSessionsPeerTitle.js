import {getUserFullName} from '@helpers/peerDisplayName';
import backend from '@backend';

export function getActiveSessionPeerTitle(peer, peerId, options = {}) {
  if(options.username) {
    const username = backend.model.peer.activeUsernames(peer)[0];
    return username ? `@${username}` : '';
  }

  if(backend.model.peer.isUser(peer)) {
    const firstName = backend.model.peer.firstName(peer);
    if(options.onlyFirstName && firstName) return firstName;
    const name = getUserFullName(peer);
    if(name) return name;
    const username = backend.model.peer.activeUsernames(peer)[0];
    if(username) return username;
    if(backend.model.peer.isDeleted(peer) && options.t) return options.t('Deleted');
  } else if(peer?.title) {
    return peer.title;
  }

  return options.t ? options.t('HiddenName') : String(peerId);
}
