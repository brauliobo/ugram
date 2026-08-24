export function getActiveQuickReactions(reactions) {
    return reactions.filter((reaction) => { var _a; return !((_a = reaction.pFlags) === null || _a === void 0 ? void 0 : _a.inactive); });
}
export function getQuickReactionValue(reaction) {
    if (reaction._ === 'availableReaction')
        return reaction.reaction;
    if (reaction._ === 'reactionEmoji')
        return reaction.emoticon;
    return undefined;
}
