import {avatarNew} from '@components/avatarNew';
import {openDialogUserProfile} from '@components/autonomousDialogList/userProfilePopup';
import PopupElement from '@components/popups';
import apiManagerProxy from '@lib/apiManagerProxy';
import rootScope from '@lib/rootScope';
import {reconcilePeer} from '@stores/peers';
import mediaSizes from '@helpers/mediaSizes';
import {getMiddleware} from '@helpers/middleware';
import {
    activateConversationSenderAvatarFromKeyboard,
    configureConversationSenderAvatar,
    getConversationUserProfilePresentation,
    routeConversationSenderAvatarTarget
} from '@components/chat/userProfileRouting';

const USER_ID = 424242;

function createDeterministicManagers(fullUser) {
    return {
        apiManager: {
            getAccountNumber: () => Promise.resolve(1),
            getAppConfig: () => Promise.resolve({}),
            getTimezonesList: () => Promise.resolve({timezones: []})
        },
        appNotificationsManager: {
            isPeerLocalMuted: () => Promise.resolve(false)
        },
        appPeersManager: {
            getPeerPhoto: () => Promise.resolve()
        },
        appPhotosManager: {
            getUserPhotos: () => Promise.resolve({count: 0, photos: []})
        },
        appProfileManager: {
            getProfileByPeerId: () => Promise.resolve(fullUser)
        },
        appStoriesManager: {
            getStealthMode: () => Promise.resolve({_: 'storiesStealthMode'}),
            getPeerStories: (peerId) => Promise.resolve({
                _: 'peerStories',
                peer: peerId,
                stories: []
            })
        },
        appUsersManager: {
            getApiUsers: () => Promise.resolve([])
        }
    };
}

export function mountConversationUserProfileE2E() {
    const host = document.createElement('main');
    host.className = 'conversation-user-profile-e2e-host';

    const peerId = USER_ID.toPeerId();
    const user = {
        _: 'user',
        id: USER_ID,
        first_name: 'Selma',
        last_name: 'Santos',
        phone: '15551234567',
        pFlags: {},
        status: {_: 'userStatusOnline', expires: Math.floor(Date.now() / 1000) + 3600},
        usernames: [{_: 'username', username: 'selma_santos', pFlags: {active: true}}]
    };
    const fullUser = {
        _: 'userFull',
        id: USER_ID,
        about: 'Deterministic profile rendered through the production profile surface.',
        pFlags: {}
    };

    const previousManagers = rootScope.managers;
    const previousPopupManagers = PopupElement.MANAGERS;
    const previousPeer = apiManagerProxy.mirrors.peers[peerId];
    const managers = createDeterministicManagers(fullUser);
    rootScope.managers = PopupElement.MANAGERS = managers;
    apiManagerProxy.mirrors.peers[peerId] = user;
    reconcilePeer(peerId, user);

    const avatarMiddleware = getMiddleware();
    const avatar = avatarNew({
        middleware: avatarMiddleware.get(),
        peerTitle: 'Selma Santos',
        size: 40
    }).node;
    avatar.dataset.peerId = peerId.toString();
    avatar.dataset.testid = 'message-sender-avatar';
    configureConversationSenderAvatar(avatar, 'Open profile');

    const avatarContainer = document.createElement('div');
    avatarContainer.className = 'bubbles-group-avatar-container';
    avatarContainer.append(avatar);

    const chatListRow = document.createElement('button');
    chatListRow.type = 'button';
    chatListRow.dataset.testid = 'chat-list-row';
    chatListRow.textContent = 'Chat list user';

    host.append(avatarContainer, chatListRow);
    document.body.append(host);

    const state = {conversationNavigations: 0};
    const openConversation = () => {
        state.conversationNavigations++;
    };
    const routeAvatar = (target) => routeConversationSenderAvatarTarget({
        target,
        presentation: getConversationUserProfilePresentation(mediaSizes.activeScreen),
        openConversation,
        showHiddenAccount: () => undefined
    });

    host.addEventListener('click', (event) => {
        routeAvatar(event.target);
    });
    host.addEventListener('keydown', activateConversationSenderAvatarFromKeyboard);
    chatListRow.addEventListener('click', openConversation);

    window.__conversationUserProfileE2E = {
        getState: () => ({...state}),
        openProfileDirectly: () => openDialogUserProfile(peerId),
        destroy: () => {
            PopupElement.getPopups().forEach((popup) => popup.forceHide());
            avatarMiddleware.destroy();
            host.remove();
            reconcilePeer(peerId);
            if(previousPeer === undefined) {
                delete apiManagerProxy.mirrors.peers[peerId];
            }
            else {
                apiManagerProxy.mirrors.peers[peerId] = previousPeer;
            }
            rootScope.managers = previousManagers;
            PopupElement.MANAGERS = previousPopupManagers;
            delete window.__conversationUserProfileE2E;
        }
    };

    return window.__conversationUserProfileE2E;
}
