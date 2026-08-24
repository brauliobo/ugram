export default function availableReactionToReaction(availableReaction) {
    return {
        _: 'reactionEmoji',
        emoticon: availableReaction.reaction
    };
}
