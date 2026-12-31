import backend from '@backend';

export function getActiveQuickReactions(reactions) {
  return reactions.filter((reaction) => !backend.model.reaction.isInactive(reaction));
}

export function getQuickReactionValue(reaction) {
  if(backend.model.reaction.isAvailableReaction(reaction))
    return reaction.reaction;
  if(backend.model.reaction.isEmoji(reaction))
    return reaction.emoticon;
  return undefined;
}
