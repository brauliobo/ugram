export default function isCommunityAdminCandidate(peer) {
    return (peer === null || peer === void 0 ? void 0 : peer._) === 'user' && !peer.pFlags.bot;
}
