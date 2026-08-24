export default function canMessageHaveFactCheck(message) {
    var _a, _b;
    if ((message === null || message === void 0 ? void 0 : message._) !== 'message') {
        return false;
    }
    if ((_b = (_a = message.media) === null || _a === void 0 ? void 0 : _a.document) === null || _b === void 0 ? void 0 : _b.sticker) {
        return false;
    }
    return true;
}
