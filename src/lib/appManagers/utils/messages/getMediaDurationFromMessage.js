export default function getMediaDurationFromMessage(message) {
    var _a;
    if (!message)
        return undefined;
    const doc = (_a = message.media) === null || _a === void 0 ? void 0 : _a.document;
    const duration = (['voice', 'audio', 'video'].includes(doc === null || doc === void 0 ? void 0 : doc.type) && doc.duration) || undefined;
    return duration;
}
