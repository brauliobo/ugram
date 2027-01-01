import {i18n} from '@lib/langPack';
import backend from '@backend';

export function getCommunityPeerParticipantsCount(peer) {
  if(!backend.model.peer.isForbidden(peer) && (backend.model.peer.isChannel(peer) || backend.model.peer.isChat(peer))) {
    return backend.model.peer.reportedParticipantsCount(peer);
  }
}

export function getCommunityPeerSubtitle(peer) {
  if(backend.model.peer.isBot(peer)) {
    return i18n('Bot');
  }
  const isNonForbiddenBroadcast = backend.model.peer.isChannel(peer) &&
    !backend.model.peer.isForbidden(peer) &&
    !backend.model.peer.isMegagroup(peer);
  const participantsCount = getCommunityPeerParticipantsCount(peer);
  if(participantsCount !== undefined) {
    return i18n(isNonForbiddenBroadcast ? 'Subscribers' : 'Members', [participantsCount]);
  }
  return isNonForbiddenBroadcast ? i18n('Channel') : i18n('Group');
}
