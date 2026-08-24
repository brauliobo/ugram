import getPeerId from '@appManagers/utils/peers/getPeerId';
import apiManagerProxy from '@lib/apiManagerProxy';
export function isCommunityRequestPrivate(request) {
    var _a;
    const peerId = getPeerId(request.peer);
    const peer = apiManagerProxy.getPeer(peerId);
    const hasPublicUsername = (peer === null || peer === void 0 ? void 0 : peer._) === 'channel' && (!!peer.username ||
        !!((_a = peer.usernames) === null || _a === void 0 ? void 0 : _a.some((username) => username.pFlags.active)));
    return (peer === null || peer === void 0 ? void 0 : peer._) === 'channelForbidden' ||
        ((peer === null || peer === void 0 ? void 0 : peer._) === 'channel' &&
            !request.pFlags.visible &&
            !!peer.pFlags.left &&
            !hasPublicUsername);
}
export function getCommunityRequestOpenPeerId(request) {
    const peerId = getPeerId(request.peer);
    const requestedBy = request.requested_by.toPeerId(false);
    const requester = apiManagerProxy.getPeer(requestedBy);
    return isCommunityRequestPrivate(request) && requester ?
        requestedBy :
        peerId;
}
