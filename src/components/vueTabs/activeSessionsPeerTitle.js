import getPeerActiveUsernames from '@appManagers/utils/peers/getPeerActiveUsernames';
import {getUserFullName} from '@helpers/peerDisplayName';

export function getActiveSessionPeerTitle(peer, peerId, options = {}) {
  if(options.username) {
    const username = getPeerActiveUsernames(peer)[0];
    return username ? `@${username}` : '';
  }

  if(peer?._ === 'user') {
    if(options.onlyFirstName && peer.first_name) return peer.first_name;
    const name = getUserFullName(peer);
    if(name) return name;
    const username = getPeerActiveUsernames(peer)[0];
    if(username) return username;
    if(peer.pFlags?.deleted && options.t) return options.t('Deleted');
  } else if(peer?.title) {
    return peer.title;
  }

  return options.t ? options.t('HiddenName') : String(peerId);
}
