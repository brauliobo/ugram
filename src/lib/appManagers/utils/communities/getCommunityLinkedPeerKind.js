import getPeerActiveUsernames from '@appManagers/utils/peers/getPeerActiveUsernames';
export function isCommunityLinkedPeerJoined(peer, dialog) {
    if ((peer === null || peer === void 0 ? void 0 : peer._) === 'user') {
        return !!dialog;
    }
    return (peer === null || peer === void 0 ? void 0 : peer._) === 'channel' && !peer.pFlags.left;
}
export default function getCommunityLinkedPeerKind(peer, linked, dialog) {
    if (isCommunityLinkedPeerJoined(peer, dialog)) {
        return 'joined';
    }
    if ((peer === null || peer === void 0 ? void 0 : peer._) === 'user') {
        if (peer.pFlags.bot) {
            return 'viewable';
        }
        if (linked.pFlags.can_view_history) {
            return 'viewable';
        }
        if (linked.visible === false) {
            return !getPeerActiveUsernames(peer).length ? 'hidden' : 'excluded';
        }
        return 'requestable';
    }
    if (linked.pFlags.can_view_history) {
        return 'viewable';
    }
    if (linked.visible === false) {
        return !getPeerActiveUsernames(peer).length ? 'hidden' : 'excluded';
    }
    return 'requestable';
}
