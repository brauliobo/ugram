import getPeerActiveUsernames from '@appManagers/utils/peers/getPeerActiveUsernames';

export function getActiveSessionPeerTitle(peer, peerId, options = {}) {
  if(options.username) {
    const username = getPeerActiveUsernames(peer)[0];
    return username ? `@${username}` : '';
  }

  if(peer?._ === 'user') {
    const name = [peer.first_name, peer.last_name].filter(Boolean).join(' ');
    if(name) return name;
    const username = getPeerActiveUsernames(peer)[0];
    if(username) return username;
    if(peer.pFlags?.deleted && options.t) return options.t('Deleted');
  } else if(peer?.title) {
    return peer.title;
  }

  return options.t ? options.t('HiddenName') : String(peerId);
}
