import {NULL_PEER_ID} from '@appManagers/constants';

export function openInConversationUserProfile(peerId) {
    void import('@components/autonomousDialogList/userProfilePopup').then(({openDialogUserProfile}) => {
        openDialogUserProfile(peerId);
    });
}

export function tryOpenInConversationUserProfile({peerId, isMobile, isPeerIdentity, openProfile = openInConversationUserProfile}) {
    if(isMobile || !isPeerIdentity || !peerId.isUser()) {
        return false;
    }
    openProfile(peerId);
    return true;
}

export function routeInConversationSenderAvatar({
    peerId,
    isMobile,
    openConversation,
    openProfile = openInConversationUserProfile,
    showHiddenAccount
}) {
    if(peerId === NULL_PEER_ID) {
        showHiddenAccount();
        return 'hidden';
    }

    if(tryOpenInConversationUserProfile({
        peerId,
        isMobile,
        isPeerIdentity: true,
        openProfile
    })) {
        return 'profile';
    }

    openConversation(peerId);
    return 'conversation';
}
