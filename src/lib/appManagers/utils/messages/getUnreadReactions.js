export default function getUnreadReactions(message) {
    const reactions = message === null || message === void 0 ? void 0 : message.reactions;
    const recentReactions = reactions === null || reactions === void 0 ? void 0 : reactions.recent_reactions;
    if (!recentReactions) {
        return;
    }
    const arr = recentReactions.filter((reaction) => reaction.pFlags.unread);
    if (!arr.length) {
        return;
    }
    return arr;
}
