export function getChatTypeChanges(draft, original) {
    return {
        privacy: draft.visibility !== original.visibility || draft.username !== original.username,
        joinToSend: draft.joinToSend !== original.joinToSend,
        joinRequest: draft.joinRequest !== original.joinRequest,
        noForwards: draft.noForwards !== original.noForwards
    };
}
export function hasChatTypeChanges(draft, original) {
    const changes = getChatTypeChanges(draft, original);
    return changes.privacy || changes.joinToSend || changes.joinRequest || changes.noForwards;
}
export function isJoinRequestVisible(isBroadcast, linkedChatId, visibility, joinToSend) {
    if (isBroadcast)
        return true;
    return linkedChatId ? joinToSend : visibility === 'public';
}
export function normalizeChatTypeUsername(value, head = 't.me/') {
    return value.startsWith(head) ? value.slice(head.length) : value;
}
export function needsLegacyGroupMigration(chat, isBroadcast, changes) {
    if(isBroadcast || (chat === null || chat === void 0 ? void 0 : chat._) !== 'chat')
        return false;
    return !!(changes.privacy || changes.joinToSend || changes.joinRequest);
}
