import backend from '@backend';
import {getPeer} from '@stores/peers';

export function isChannelPeer(peer) {
  return backend.model.peer.isChannel(peer);
}

export function isMegagroupPeer(peer) {
  return backend.model.peer.isMegagroup(peer);
}

export function isBroadcastPeer(peer) {
  return backend.model.peer.isBroadcastChannel(peer);
}

export function isBroadcastGroupPeer(peer) {
  return backend.model.peer.isBroadcastGroup(peer);
}

export function isBotPeer(peer) {
  return backend.model.peer.isBot(peer);
}

export function isForumPeer(peer) {
  return backend.model.peer.isForum(peer);
}

export function isMonoforumPeer(peer) {
  return backend.model.peer.isMonoforum(peer);
}

export function isAnyGroupPeer(peer) {
  return backend.model.peer.isAnyGroup(peer);
}

export function isLikeGroupPeer(peer) {
  return backend.model.peer.isLikeGroup(peer);
}

export function canPinMessagePeer(peer) {
  return backend.model.peer.canPinMessage(peer);
}

export function canSendFromPeer(peer, action = 'send_messages', options = {}) {
  return backend.model.peer.canSend(peer, action, options);
}

export function canManageDirectMessagesFromPeer(peer, getPeerValue = getPeer) {
  return backend.model.peer.canManageDirectMessages(peer, getPeerValue);
}

export function readNoForwards(peer, fullPeer) {
  return backend.model.peer.hasNoForwards(peer, fullPeer);
}

export function readStarsAmount(peer, fullPeer) {
  const stars = fullPeer?.send_paid_messages_stars ?? peer?.send_paid_messages_stars;
  return stars ? +stars : undefined;
}

export function isPremiumRequiredFromPeer(peer, fullPeer, premium) {
  return backend.model.peer.isPremiumRequired(peer, fullPeer, premium);
}

export function readPeerFlags(peer) {
  return {
    canPinMessage: canPinMessagePeer(peer),
    isAnyGroup: isAnyGroupPeer(peer),
    isBot: isBotPeer(peer),
    isBroadcast: isBroadcastPeer(peer),
    isBroadcastGroup: isBroadcastGroupPeer(peer),
    isChannel: isChannelPeer(peer),
    isForum: isForumPeer(peer),
    isLikeGroup: isLikeGroupPeer(peer),
    isMegagroup: isMegagroupPeer(peer),
    isMonoforum: isMonoforumPeer(peer),
    isRestricted: backend.model.peer.isRestricted(peer)
  };
}

export function readPeerFlagsById(peerId) {
  return readPeerFlags(getPeer(peerId));
}
