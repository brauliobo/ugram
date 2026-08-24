// Note: after saving privacy rules, the cached users are objects instead of being numbers
export const getUserId = (user) => {
    var _a;
    if (user instanceof Object)
        return (_a = user.user_id) === null || _a === void 0 ? void 0 : _a.toPeerId(true);
    return user.toPeerId(true);
};
