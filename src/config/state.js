import { IS_MOBILE } from '@environment/userAgent';
import App from '@config/app';
import {LOCAL_STATE_INIT} from '@/backends/shared/localState';
import {SETTINGS_INIT} from '@/backends/shared/localSettings/defaults';

const STATE_VERSION = App.version;
const BUILD = App.build;
export const STATE_INIT = {
    ...LOCAL_STATE_INIT,
    allDialogsLoaded: {},
    pinnedOrders: {},
    unreadMarksLoaded: false,
    communityDialogs: {},
    botCommands: {},
    contactsListCachedTime: 0,
    updates: {},
    secretChatTransport: {
        chats: [],
        queue: {
            requestedMaxQts: 0,
            acknowledgedMaxQts: 0,
            lastResultCount: 0
        }
    },
    filtersArr: [],
    folderTagsEnabled: false,
    maxSeenMsgId: 0,
    stateCreatedTime: Date.now(),
    topPeersCache: {},
    version: STATE_VERSION,
    build: BUILD,
    authState: {
        _: IS_MOBILE ? 'authStateSignIn' : 'authStateSignQr'
    },
    appConfig: {}
};
export const COMMON_STATE_INIT = {
    settings: SETTINGS_INIT
};
