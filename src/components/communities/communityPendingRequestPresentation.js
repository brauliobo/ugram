export function getCommunityPendingRequestSuggestionKey(peer) {
  if(peer?._ === 'user' && peer.pFlags.bot) return 'Community.SuggestedBot';
  if(peer?._ === 'channel' && peer.pFlags.broadcast) return 'Community.SuggestedChannel';
  return 'Community.SuggestedGroup';
}
