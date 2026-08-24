import apiManagerProxy from '@lib/apiManagerProxy';
/**
 * Peer the stars are about to be spent on, to be passed as `spend_purpose_peer` of `inputStorePaymentStarsTopup`.
 * Only bots and channels count as a purpose, monoforums resolve to their broadcast.
 */
export default function getStarsSpendPurposePeerId(peerId) {
    var _a, _b;
    if (!peerId) {
        return;
    }
    const peer = apiManagerProxy.getPeer(peerId);
    if (!peer) {
        return;
    }
    if (peer._ === 'channel') {
        return ((_a = peer.pFlags) === null || _a === void 0 ? void 0 : _a.monoforum) && peer.linked_monoforum_id ?
            peer.linked_monoforum_id.toPeerId(true) :
            peerId;
    }
    return peer._ === 'user' && ((_b = peer.pFlags) === null || _b === void 0 ? void 0 : _b.bot) ? peerId : undefined;
}
