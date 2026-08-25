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
import {createUserProfileDialogController} from '@components/profile/userProfileDialogController';

const USER_ID = 424242;

function createDeterministicManagers(fullUser, state) {
    return {
        apiManager: {
            getAccountNumber: () => Promise.resolve(1),
            getAppConfig: () => Promise.resolve({}),
            getTimezonesList: () => Promise.resolve({timezones: []})
        },
        appNotificationsManager: {
            isPeerLocalMuted: () => Promise.resolve(state.muted)
        },
        appPeersManager: {
            getPeerPhoto: () => Promise.resolve(),
            isContact: () => state.isContact
        },
        appPhotosManager: {
            getUserPhotos: () => Promise.resolve({count: 0, photos: []})
        },
        appProfileManager: {
            getProfileByPeerId: () => Promise.resolve({
                ...fullUser,
                pFlags: {...fullUser.pFlags, blocked: state.blocked}
            })
        },
        appMessagesManager: {
            getSearchCounters: () => Promise.resolve([
                {count: 3},
                {count: 2},
                {count: 1},
                {count: 1}
            ]),
            togglePeerMute: ({mute}) => {
                state.muted = mute;
                state.muteToggles++;
                return Promise.resolve();
            }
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
            getApiUsers: () => Promise.resolve([]),
            toggleBlock: (peerId, blocked) => {
                state.blockToggles.push({peerId, blocked});
                return Promise.resolve();
            }
        },
        rootScope: {
            getPremium: () => Promise.resolve(false)
        }
    };
}

export function mountConversationUserProfileE2E() {
    const host = document.createElement('main');
    host.className = 'conversation-user-profile-e2e-host';
    document.body.classList.add('animation-level-0');
    document.body.style.setProperty('--ripple-duration', '0s');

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
        birthday: {_: 'birthday', day: 14, month: 4, year: 1992},
        common_chats_count: 3,
        location: {
            _: 'channelLocation',
            address: 'Recife, Brazil',
            geo_point: {_: 'geoPointEmpty'}
        },
        pFlags: {
            phone_calls_available: true,
            stories_pinned_available: true
        },
        profile_photo: {dc_id: 4},
        saved_music: {
            attributes: [{_: 'documentAttributeAudio', performer: 'Ugram', title: 'Profile theme'}]
        },
        stories: {
            count: 1,
            stories: [{id: 8, media: {}}]
        },
        pinned_gifts: [{id: 41, saved: {pFlags: {pinned_to_top: true}}}]
    };

    const state = {
        actions: [],
        blockToggles: [],
        blocked: false,
        conversationNavigations: 0,
        isContact: true,
        muted: false,
        muteToggles: 0
    };
    const previousManagers = rootScope.managers;
    const previousPopupManagers = PopupElement.MANAGERS;
    const previousPeer = apiManagerProxy.mirrors.peers[peerId];
    const previousMyId = rootScope.myId;
    const managers = createDeterministicManagers(fullUser, state);
    rootScope.managers = PopupElement.MANAGERS = managers;
    rootScope.myId = (777777).toPeerId();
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

    const openConversation = () => {
        state.conversationNavigations++;
    };
    const closeProfile = () => {
        PopupElement.POPUPS.findLast((popup) => popup.element.classList.contains('popup-user-profile'))?.forceHide();
    };
    const recordAction = (action) => (_peerId, value) => {
        state.actions.push({action, value});
        if(action === 'message') {
            state.conversationNavigations++;
        }
        if(action === 'toggleMute') {
            state.muted = value;
            state.muteToggles++;
        }
        if(action === 'block') {
            state.blocked = true;
        }
        if(action === 'unblock') {
            state.blocked = false;
        }
        return Promise.resolve();
    };
    const profileController = createUserProfileDialogController({
        peerId,
        close: closeProfile,
        actions: {
            addContact: recordAction('addContact'),
            birthday: recordAction('birthday'),
            block: recordAction('block'),
            call: recordAction('call'),
            copy: recordAction('copy'),
            edit: recordAction('edit'),
            location: recordAction('location'),
            message: recordAction('message'),
            openAvatar: recordAction('openAvatar'),
            openGift: recordAction('openGift'),
            openSavedMusic: recordAction('openSavedMusic'),
            openSection: recordAction('openSection'),
            openStories: recordAction('openStories'),
            openStory: recordAction('openStory'),
            qr: recordAction('qr'),
            report: recordAction('report'),
            share: recordAction('share'),
            toggleMute: recordAction('toggleMute'),
            unblock: recordAction('unblock')
        }
    });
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
        openProfileDirectly: (mode = 'contact') => {
            state.isContact = mode === 'contact';
            state.blocked = mode === 'blocked';
            openDialogUserProfile(peerId, {controller: profileController});
        },
        destroy: async() => {
            PopupElement.POPUPS.slice().forEach((popup) => popup.forceHide());
            avatarMiddleware.destroy();
            host.remove();
            await new Promise((resolve) => setTimeout(resolve, 300));
            document.body.classList.remove('animation-level-0');
            document.body.style.removeProperty('--ripple-duration');
            reconcilePeer(peerId);
            if(previousPeer === undefined) {
                delete apiManagerProxy.mirrors.peers[peerId];
            }
            else {
                apiManagerProxy.mirrors.peers[peerId] = previousPeer;
            }
            rootScope.managers = previousManagers;
            rootScope.myId = previousMyId;
            PopupElement.MANAGERS = previousPopupManagers;
            delete window.__conversationUserProfileE2E;
        }
    };

    return window.__conversationUserProfileE2E;
}
