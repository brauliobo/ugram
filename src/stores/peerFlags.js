import hasRights from '@appManagers/utils/chats/hasRights';
import isPeerRestricted from '@appManagers/utils/peers/isPeerRestricted';
import canSendToUser from '@appManagers/utils/users/canSendToUser';
import {getPeer} from '@stores/peers';

export function isChannelPeer(peer) {
  return peer?._ === 'channel' || peer?._ === 'channelForbidden';
}

export function isMegagroupPeer(peer) {
  return !!peer?.pFlags?.megagroup;
}

export function isBroadcastPeer(peer) {
  return isChannelPeer(peer) && !isMegagroupPeer(peer);
}

export function isBroadcastGroupPeer(peer) {
  return !!peer?.pFlags?.gigagroup;
}

export function isBotPeer(peer) {
  return peer?._ === 'user' && !!peer?.pFlags?.bot;
}

export function isForumPeer(peer) {
  return !!peer?.pFlags?.forum;
}

export function isMonoforumPeer(peer) {
  return peer?._ === 'channel' && !!peer?.pFlags?.monoforum;
}

export function isAnyGroupPeer(peer) {
  return !!peer && !isBroadcastPeer(peer) && peer._ !== 'user' && peer._ !== 'community' && peer._ !== 'communityForbidden';
}

export function isLikeGroupPeer(peer) {
  return isAnyGroupPeer(peer) || !!peer?.pFlags?.signature_profiles;
}

export function canPinMessagePeer(peer) {
  return peer?._ === 'user' || hasRights(peer, 'pin_messages');
}

export function canSendFromPeer(peer, action = 'send_messages', options = {}) {
  if(isPeerRestricted(peer, options.canChangeSensitive)) return false;
  if(options.freezeAppealPeerId && options.peerId !== options.freezeAppealPeerId) return false;
  if(peer?._ === 'user') return canSendToUser(peer);
  if(options.topicClosed && !options.canManageTopic) return false;
  return hasRights(peer, action, undefined, options.isThread);
}

export function canManageDirectMessagesFromPeer(peer, getPeerValue = getPeer) {
  if(peer?._ !== 'channel') return false;
  let chat = peer;
  if(chat.pFlags?.monoforum && chat.linked_monoforum_id) {
    chat = getPeerValue(chat.linked_monoforum_id.toPeerId(true)) || chat;
  }
  return !!chat.admin_rights?.pFlags?.manage_direct_messages;
}

export function readNoForwards(peer, fullPeer) {
  if(peer?._ === 'user') {
    return !!(fullPeer?.pFlags?.noforwards_my_enabled || fullPeer?.pFlags?.noforwards_peer_enabled);
  }
  return !!peer?.pFlags?.noforwards;
}

export function readStarsAmount(peer, fullPeer) {
  const stars = fullPeer?.send_paid_messages_stars ?? peer?.send_paid_messages_stars;
  return stars ? +stars : undefined;
}

export function isPremiumRequiredFromPeer(peer, fullPeer, premium) {
  if(peer?._ !== 'user') return false;
  return !premium && !!(fullPeer?.pFlags?.contact_require_premium || peer.pFlags?.contact_require_premium);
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
    isRestricted: isPeerRestricted(peer)
  };
}

export function readPeerFlagsById(peerId) {
  return readPeerFlags(getPeer(peerId));
}
