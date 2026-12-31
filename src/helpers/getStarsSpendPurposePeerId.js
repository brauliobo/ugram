import apiManagerProxy from '@lib/apiManagerProxy';
import backend from '@backend';
/**
 * Peer the stars are about to be spent on, to be passed as `spend_purpose_peer` of `inputStorePaymentStarsTopup`.
 * Only bots and channels count as a purpose, monoforums resolve to their broadcast.
 */
export default function getStarsSpendPurposePeerId(peerId) {
    if (!peerId) {
        return;
    }
    const peer = apiManagerProxy.getPeer(peerId);
    if (!peer) {
        return;
    }
    if (backend.model.peer.isChannel(peer) && !backend.model.peer.isForbidden(peer)) {
        return backend.model.peer.isMonoforum(peer) && peer.linked_monoforum_id ?
            peer.linked_monoforum_id.toPeerId(true) :
            peerId;
    }
    return backend.model.peer.isBot(peer) ? peerId : undefined;
}
