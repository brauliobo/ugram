import hasRights from '@appManagers/utils/chats/hasRights';
export default function canRemoveCommunityPeer(community, peer) {
    if ((community === null || community === void 0 ? void 0 : community._) === 'community' &&
        hasRights(community, 'manage_linked_peers')) {
        return true;
    }
    if ((peer === null || peer === void 0 ? void 0 : peer._) === 'user') {
        return false;
    }
    return ((peer === null || peer === void 0 ? void 0 : peer._) === 'chat' ||
        (peer === null || peer === void 0 ? void 0 : peer._) === 'channel') && !!peer.pFlags.creator;
}
