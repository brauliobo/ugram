export default function isEphemeralMessage(message) {
    var _a;
    const value = message;
    return (value === null || value === void 0 ? void 0 : value._) === 'message' &&
        !!((_a = value.pFlags) === null || _a === void 0 ? void 0 : _a.ephemeral) &&
        value.ephemeral_id !== undefined;
}
