import backend from '@backend';

export function getCommunityPendingRequestSuggestionKey(peer) {
  if(backend.model.peer.isBot(peer)) return 'Community.SuggestedBot';
  if(backend.model.peer.isChannel(peer) && !backend.model.peer.isForbidden(peer) && backend.model.peer.hasBroadcastFlag(peer)) {
    return 'Community.SuggestedChannel';
  }
  return 'Community.SuggestedGroup';
}
