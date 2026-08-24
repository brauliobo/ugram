export function openInConversationUserProfile(peerId) {
    void import('@components/autonomousDialogList/userProfilePopup').then(({ openDialogUserProfile }) => {
        openDialogUserProfile(peerId);
    });
}
export function tryOpenInConversationUserProfile({ peerId, isMobile, isPeerIdentity, openProfile = openInConversationUserProfile }) {
    if (isMobile || !isPeerIdentity || !peerId.isUser()) {
        return false;
    }
    openProfile(peerId);
    return true;
}
