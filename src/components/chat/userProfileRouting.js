import {NULL_PEER_ID} from '@appManagers/constants';
import findUpClassName from '@helpers/dom/findUpClassName';
import {ScreenSize} from '@helpers/mediaSizes';

export const ConversationUserProfilePresentation = Object.freeze({
    modal: 'modal',
    navigation: 'navigation'
});

export function getConversationUserProfilePresentation(screenSize) {
    return screenSize === ScreenSize.large ?
        ConversationUserProfilePresentation.modal :
        ConversationUserProfilePresentation.navigation;
}

export function openInConversationUserProfile(peerId) {
    void import('@components/autonomousDialogList/userProfilePopup').then(({openDialogUserProfile}) => {
        openDialogUserProfile(peerId);
    });
}

export function tryOpenInConversationUserProfile({peerId, presentation, isPeerIdentity, openProfile = openInConversationUserProfile}) {
    if(presentation !== ConversationUserProfilePresentation.modal || !isPeerIdentity || !peerId.isUser()) {
        return false;
    }
    openProfile(peerId);
    return true;
}

export function routeInConversationSenderAvatar({
    peerId,
    presentation,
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
        presentation,
        isPeerIdentity: true,
        openProfile
    })) {
        return 'profile';
    }

    openConversation(peerId);
    return 'conversation';
}

export function configureConversationSenderAvatar(avatar, accessibleName) {
    avatar.classList.add('bubbles-group-avatar', 'user-avatar');
    avatar.setAttribute('role', 'button');
    avatar.tabIndex = 0;
    avatar.setAttribute('aria-label', accessibleName);
    return avatar;
}

export function routeConversationSenderAvatarTarget({target, ...options}) {
    const avatar = findUpClassName(target, 'bubbles-group-avatar');
    if(!avatar) {
        return;
    }

    return routeInConversationSenderAvatar({
        ...options,
        peerId: avatar.dataset.peerId.toPeerId()
    });
}

export function activateConversationSenderAvatarFromKeyboard(event) {
    if(event.key !== 'Enter' && event.key !== ' ') {
        return false;
    }

    const avatar = findUpClassName(event.target, 'bubbles-group-avatar');
    if(!avatar) {
        return false;
    }

    event.preventDefault();
    avatar.click();
    return true;
}
