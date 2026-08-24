export function createDirectMessagesDraft(linkedChat) {
    return {
        enabled: !!linkedChat,
        stars: (linkedChat === null || linkedChat === void 0 ? void 0 : linkedChat._) === 'channel' ? +linkedChat.send_paid_messages_stars || 0 : 0
    };
}
export function directMessagesDraftHasChanges(initial, draft) {
    return initial.enabled !== draft.enabled || (draft.enabled && initial.stars !== draft.stars);
}
export function getDirectMessagesSaveValues(draft) {
    return {
        stars: draft.enabled ? draft.stars : 0,
        enabled: draft.enabled
    };
}
