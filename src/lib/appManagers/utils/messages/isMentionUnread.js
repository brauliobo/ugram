export default function isMentionUnread(message) {
    var _a;
    if (!message) {
        return false;
    }
    const doc = (_a = message.media) === null || _a === void 0 ? void 0 : _a.document;
    return !!(message.pFlags.media_unread &&
        message.pFlags.mentioned &&
        (!doc ||
            !['voice', 'round'].includes(doc.type)));
}
