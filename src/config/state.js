import { IS_MOBILE } from '@environment/userAgent';
import App from '@config/app';
import {SETTINGS_INIT} from '@/backends/shared/localSettings/defaults';

const STATE_VERSION = App.version;
const BUILD = App.build;
export const STATE_INIT = {
    allDialogsLoaded: {},
    pinnedOrders: {},
    communityDialogs: {},
    joinedCommunityIds: null,
    botCommands: {},
    // contactsList: [],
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
    maxSeenMsgId: 0,
    stateCreatedTime: Date.now(),
    recentEmoji: [],
    recentCustomEmoji: [],
    emojiVariants: {},
    topPeersCache: {},
    recentSearch: [],
    version: STATE_VERSION,
    build: BUILD,
    authState: {
        _: IS_MOBILE ? 'authStateSignIn' : 'authStateSignQr'
    },
    hiddenPinnedMessages: {},
    hideChatJoinRequests: {},
    botConnectionReviews: [],
    // stateId: nextRandomUint(32),
    notifySettings: {},
    confirmedWebViews: [],
    hiddenSimilarChannels: [],
    appConfig: {},
    accountThemes: {},
    birthdayContactsDismissedDayKey: undefined,
    dontShowPaidMessageWarningFor: [],
    accountContentSettings: {},
    unconfirmedAuthorizations: []
};
export const COMMON_STATE_INIT = {
    settings: SETTINGS_INIT
};
