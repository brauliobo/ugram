export function getCommunityAddMode(rights) {
    return (rights === null || rights === void 0 ? void 0 : rights.pFlags.manage_linked_peers) ? 'admins' : 'all';
}
export function rightsWithCommunityAddMode(mode, current) {
    var _a;
    const pFlags = Object.assign({}, current === null || current === void 0 ? void 0 : current.pFlags);
    if (mode === 'admins') {
        pFlags.manage_linked_peers = true;
    }
    else {
        delete pFlags.manage_linked_peers;
    }
    return Object.assign(Object.assign({}, current), { _: 'chatBannedRights', pFlags, until_date: (_a = current === null || current === void 0 ? void 0 : current.until_date) !== null && _a !== void 0 ? _a : 2147483647 });
}
