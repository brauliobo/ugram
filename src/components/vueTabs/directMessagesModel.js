import backend from '@backend';

export function createDirectMessagesDraft(linkedChat) {
    return {
        enabled: !!linkedChat,
        stars: backend.model.peer.isChannel(linkedChat) && !backend.model.peer.isForbidden(linkedChat) ? +(backend.model.peer.paidMessagesStars(linkedChat) || 0) : 0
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
