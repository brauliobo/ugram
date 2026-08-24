import type {AvailableReaction, Reaction} from '@layer';

export function getActiveQuickReactions(reactions: AvailableReaction[]) {
  return reactions.filter((reaction) => !reaction.pFlags?.inactive);
}

export function getQuickReactionValue(reaction: AvailableReaction | Reaction) {
  if(reaction._ === 'availableReaction') return reaction.reaction;
  if(reaction._ === 'reactionEmoji') return reaction.emoticon;
  return undefined;
}
