export function getActiveQuickReactions(reactions) {
  return reactions.filter((reaction) => !reaction.pFlags?.inactive);
}

export function getQuickReactionValue(reaction) {
  if(reaction?._ === 'availableReaction')
    return reaction.reaction;
  if(reaction?._ === 'reactionEmoji')
    return reaction.emoticon;
  return undefined;
}
