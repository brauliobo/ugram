export function getPrivateSearchQuery(payload) {
    return payload.query || '';
}
export function getPrivateSearchThreadId(payload) {
    return payload.threadId || 0;
}
