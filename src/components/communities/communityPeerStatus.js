import { i18n } from '@lib/langPack';
export function getCommunityPeerParticipantsCount(peer) {
    if ((peer === null || peer === void 0 ? void 0 : peer._) === 'channel' || (peer === null || peer === void 0 ? void 0 : peer._) === 'chat') {
        return peer.participants_count;
    }
}
export function getCommunityPeerSubtitle(peer) {
    if ((peer === null || peer === void 0 ? void 0 : peer._) === 'user' && peer.pFlags.bot) {
        return i18n('Bot');
    }
    const participantsCount = getCommunityPeerParticipantsCount(peer);
    if (participantsCount !== undefined) {
        return i18n((peer === null || peer === void 0 ? void 0 : peer._) === 'channel' && !peer.pFlags.megagroup ?
            'Subscribers' :
            'Members', [participantsCount]);
    }
    return (peer === null || peer === void 0 ? void 0 : peer._) === 'channel' && !peer.pFlags.megagroup ?
        i18n('Channel') :
        i18n('Group');
}
