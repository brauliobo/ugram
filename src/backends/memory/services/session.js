import {
  MESSAGES_ALBUM_MAX_SIZE,
  SERVER_IMAGE_MIME_TYPES,
  SUGGESTED_POST_DEFAULT_STARS_COMMISSION,
  SUGGESTED_POST_WAIT_FOR_REWARD_HOURS,
  TOPIC_COLORS
} from '@backend/constants';
import {buildService} from './helpers';

export function createMemorySessionService(store, _events, context) {
  const connectionStatus = Object.freeze({online: true, status: 'connected'});
  const appConfig = Object.freeze({});
  const limits = Object.freeze({
    albumSize:                    MESSAGES_ALBUM_MAX_SIZE,
    bioLength:                    70,
    captionLength:                4096,
    chatsPerFolder:               100,
    favoriteStickers:             5,
    fileSize:                     100 * 1024 * 1024,
    folderInviteLinks:            3,
    folders:                      10,
    joinedChannels:               500,
    joinedSharedFolders:          3,
    messageLength:                4096,
    photoMimeTypes:               Object.freeze([...SERVER_IMAGE_MIME_TYPES]),
    pinnedDialogs:                100,
    pinnedDialogsInFolder:        100,
    pinnedSavedDialogs:           5,
    pinnedTopics:                 5,
    publicLinks:                  10,
    reactionsPerMessage:          11,
    savedGifs:                    200,
    similarChannels:              10,
    suggestedPostRewardHours:     SUGGESTED_POST_WAIT_FOR_REWARD_HOURS,
    suggestedPostStarsCommission: SUGGESTED_POST_DEFAULT_STARS_COMMISSION / 1000,
    topicColors:                  TOPIC_COLORS
  });

  return buildService('session', context, {
    getMyId: () => store.myId,
    getPremium: () => Boolean(store.users.get(store.myId)?.flags?.premium),
    hasAnyAccountPremium: () => Boolean(store.users.get(store.myId)?.flags?.premium),
    isOffline: () => false,
    getConnectionStatus: () => connectionStatus,
    getServerTimeOffset: () => 0,
    getAppConfig: () => appConfig,
    getConfig: () => Object.freeze({}),
    getPrimaryEndpointId: () => 1,
    getLimits: () => limits
  }, {
    peekMyId: () => store.myId,
    peekPremium: () => Boolean(store.users.get(store.myId)?.flags?.premium),
    peekAppConfig: () => appConfig,
    peekLimits: () => limits,
    peekConnectionStatus: () => connectionStatus,
    peekPremiumFeaturesHidden: () => true,
    peekPremiumPurchaseBlocked: () => true,
    peekOpenTabsCount: () => 1,
    peekAllTabStates: () => Object.freeze([]),
    peekTabState: () => undefined,
    peekHasTabOpenFor: () => false,
    peekOldVersion: () => undefined
  });
}
