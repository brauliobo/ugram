/**
 * The Community a chat or a user is linked to, if any. Only channels and users can carry
 * the link, so anything else resolves to undefined rather than reading a missing field.
 */
export default function getLinkedCommunityId(peer) {
    var _a;
    return (peer === null || peer === void 0 ? void 0 : peer._) === 'channel' || (peer === null || peer === void 0 ? void 0 : peer._) === 'user' ?
        (_a = peer.linked_community_id) === null || _a === void 0 ? void 0 : _a.toChatId() :
        undefined;
}
