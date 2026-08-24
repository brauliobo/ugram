export default function getParticipantsCount(chatFull) {
    var _a, _b;
    return chatFull.participants_count ||
        ((_b = (_a = chatFull.participants) === null || _a === void 0 ? void 0 : _a.participants) === null || _b === void 0 ? void 0 : _b.length) ||
        1;
}
