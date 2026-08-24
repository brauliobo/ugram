export function canSaveMessageMediaWithNoForwards(message) {
    var _a;
    const document = (_a = message.media) === null || _a === void 0 ? void 0 : _a.document;
    if (!document) {
        return false;
    }
    return !['video', 'gif', 'round', 'sticker'].includes(document.type);
}
export default function canSaveMessageMedia(message, noForwards) {
    var _a;
    return message &&
        !message.pFlags.is_outgoing &&
        !((_a = message.media) === null || _a === void 0 ? void 0 : _a.extended_media) &&
        (!(message.pFlags.noforwards || noForwards) || canSaveMessageMediaWithNoForwards(message));
}
