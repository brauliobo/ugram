import isPeerRestricted from '@appManagers/utils/peers/isPeerRestricted';
export default function getPeerPhoto(peer) {
    if (!peer || isPeerRestricted(peer, false)) {
        return;
    }
    const photo = peer === null || peer === void 0 ? void 0 : peer.photo;
    if ((photo === null || photo === void 0 ? void 0 : photo._) === 'userProfilePhoto' || (photo === null || photo === void 0 ? void 0 : photo._) === 'chatPhoto') {
        return photo;
    }
}
