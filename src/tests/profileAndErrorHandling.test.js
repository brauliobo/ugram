import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {nextTick} from 'vue';
import {mountVueRegion, VueRegionMode} from '@/vue';
import {
  getApiErrorType,
  isDeletedOrEmptyPeer,
  isDeletedOrUnavailableError
} from '@helpers/isDeletedOrUnavailableError';

const testState = vi.hoisted(() => {
  vi.stubGlobal('matchMedia', vi.fn(() => ({
    matches: false,
    media: '',
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {}
  })));
  const listeners = new Map();
  const eventSource = {
    addEventListener(name, listener) {
      const list = listeners.get(name) || [];
      list.push(listener);
      listeners.set(name, list);
    },
    removeEventListener(name, listener) {
      const list = listeners.get(name) || [];
      listeners.set(name, list.filter((entry) => entry !== listener));
    },
    dispatchEvent() {},
    getPremium: () => false,
    managers: {
      appPrivacyManager: {
        getContentSettings: vi.fn(() => Promise.resolve({pFlags: {}}))
      },
      rootScope: {
        getPremium: vi.fn(() => Promise.resolve(false))
      }
    },
    myId: {isUser: () => true, toString: () => '99', toUserId: () => 99}
  };
  const state = {
    cachedPeer: undefined,
    cachedFullPeer: undefined,
    eventSource
  };
  return state;
});

vi.mock('@lib/rootScope', () => ({default: testState.eventSource}));
vi.mock('@lib/apiManagerProxy', () => ({
  default: {
    getPeer: () => testState.cachedPeer,
    getUser: () => testState.cachedPeer
  }
}));
vi.mock('@stores/peers', () => ({
  getPeer: () => testState.cachedPeer,
  getPeerAccessor: () => Object.assign(() => testState.cachedPeer, {subscribe: () => () => {}})
}));
vi.mock('@stores/fullPeers', () => ({
  getCachedFullPeer: () => testState.cachedFullPeer,
  getFullPeerAccessor: () => Object.assign(() => testState.cachedFullPeer, {subscribe: () => () => {}})
}));
vi.mock('@stores/communities', () => ({
  communitiesStore: {getCommunityFulls: () => ({})}
}));
vi.mock('@stores/contentSettings', () => ({
  default: () => ({
    sensitiveEnabled: () => false,
    sensitiveCanChange: () => false,
    needAgeVerification: () => false,
    ageVerified: () => false,
    ignoreRestrictionReasons: () => [],
    refresh: vi.fn(() => Promise.resolve(true)),
    dispose: () => {}
  })
}));
vi.mock('@stores/premium', () => ({
  default: () => () => false
}));
vi.mock('@components/popups/myQrCode', () => ({default: vi.fn()}));
vi.mock('@helpers/clipboard', () => ({copyTextToClipboard: vi.fn()}));
vi.mock('@components/appNavigationController', () => ({
  default: {
    registerEscapeHandler: () => () => {}
  }
}));
vi.mock('@lib/langPack', () => {
  const labels = {
    HiddenName: 'Deleted Account',
    ALongTimeAgo: 'last seen a long time ago',
    Deleted: 'Deleted',
    'Error.AnError': 'An error occurred. Please try again later.',
    Retry: 'Retry',
    StarGiftUnavailableTitle: 'Unavailable'
  };
  const i18n = (key) => {
    const span = document.createElement('span');
    span.textContent = labels[key] || key;
    return span;
  };
  const I18n = {
    format: (key) => labels[key] || key,
    getIsRTL: () => false,
    getSnapshot: () => ({isRTL: false}),
    i18n,
    subscribe: () => () => {}
  };
  return {default: I18n, i18n};
});

import UserProfileDialog from '@components/profile/UserProfileDialog.vue';
import {createUserProfileDialogViewController} from '@components/profile/userProfileDialogController';
import {loadProductionUserProfileSnapshot} from '@components/profile/userProfileDialogProduction';
import {createPeerProfileController} from '@components/profile/peerProfileController';
import {createPrivacyAndSecurityController} from '@components/vueTabs/privacyAndSecurityModel';
import {mockBackend} from '@/tests/helpers/mockBackend';

function createPeerId(id) {
  return {
    isUser: () => true,
    toString: () => String(id),
    toUserId: () => id
  };
}

function createMiddleware() {
  const middleware = () => true;
  middleware.create = () => ({
    clean() {},
    destroy() {},
    get: () => middleware
  });
  return middleware;
}

const LABELS = {
  HiddenName: 'Deleted Account',
  ALongTimeAgo: 'last seen a long time ago',
  Deleted: 'Deleted',
  'Error.AnError': 'An error occurred. Please try again later.',
  Retry: 'Retry',
  StarGiftUnavailableTitle: 'Unavailable',
  Message: 'Message',
  Call: 'Call',
  More: 'More',
  'ChatList.Context.Mute': 'Mute',
  'ChatList.Context.Unmute': 'Unmute'
};

const translate = (key) => LABELS[key] || key;

async function flush() {
  await Promise.resolve();
  await nextTick();
  await Promise.resolve();
  await nextTick();
}

describe('deleted/unavailable error classification', () => {
  it('classifies Telegram deleted/unavailable RPC errors and empty peers accurately', () => {
    expect(getApiErrorType({type: 'USER_ID_INVALID'})).toBe('USER_ID_INVALID');
    expect(isDeletedOrUnavailableError({type: 'USER_ID_INVALID'})).toBe(true);
    expect(isDeletedOrUnavailableError({type: 'PEER_ID_INVALID'})).toBe(true);
    expect(isDeletedOrUnavailableError({type: 'CHANNEL_PRIVATE'})).toBe(true);
    expect(isDeletedOrUnavailableError({type: 'CHANNEL_INVALID'})).toBe(true);
    expect(isDeletedOrUnavailableError({type: 'USER_DEACTIVATED'})).toBe(true);
    expect(isDeletedOrUnavailableError({type: 'USER_DEACTIVATED_BAN'})).toBe(true);
    expect(isDeletedOrUnavailableError(new Error('NETWORK_TIMEOUT'))).toBe(false);

    expect(isDeletedOrEmptyPeer({_: 'userEmpty', id: 10})).toBe(true);
    expect(isDeletedOrEmptyPeer({_: 'user', id: 10, pFlags: {deleted: true}})).toBe(true);
    expect(isDeletedOrEmptyPeer({_: 'channelForbidden', id: 20})).toBe(true);
    expect(isDeletedOrEmptyPeer({_: 'user', id: 10, pFlags: {}})).toBe(false);
  });
});

describe('UserProfileDialog resilience on deleted/unavailable peers and errors', () => {
  let host;
  let mountHandle;

  beforeEach(() => {
    vi.clearAllMocks();
    testState.cachedPeer = undefined;
    testState.cachedFullPeer = undefined;
    host = document.createElement('div');
    document.body.append(host);
  });

  afterEach(() => {
    mountHandle?.unmount();
    mountHandle = undefined;
    host?.remove();
    host = undefined;
  });

  it('clears loading, hides skeletons, and shows Deleted Account for userEmpty and pFlags.deleted peers', async() => {
    const peerId = createPeerId(401);
    const deletedPeers = [
      {_: 'userEmpty', id: 401},
      {_: 'user', id: 401, pFlags: {deleted: true}}
    ];

    for(const deletedPeer of deletedPeers) {
      testState.cachedPeer = deletedPeer;
      const managers = ((__m) => { mockBackend({messages: {...__m.appMessagesManager, ...(__m.appMessagesManager?.filterMessagesByInputFilterFromStorage ? {filterCachedMessages: __m.appMessagesManager.filterMessagesByInputFilterFromStorage} : {})}, account: {...__m.appNotificationsManager}, peers: {...__m.appPeersManager, ...(__m.appPeersManager?.getInputPeerById ? {resolvePeerRef: __m.appPeersManager.getInputPeerById} : {}), ...(__m.appPeersManager?.getOutputPeer ? {resolveOutputPeer: __m.appPeersManager.getOutputPeer} : {})}, profile: {...__m.appProfileManager}}); return __m; })({
        appMessagesManager: {getSearchCounters: vi.fn()},
        appNotificationsManager: {isPeerLocalMuted: vi.fn()},
        appPeersManager: {getPeer: vi.fn(), isContact: vi.fn()},
        appProfileManager: {getProfileByPeerId: vi.fn()}
      });

      const controller = createUserProfileDialogViewController({
        actionController: {},
        load: () => loadProductionUserProfileSnapshot(peerId, {
          getCachedUser: () => deletedPeer,
          managers,
          myId: testState.eventSource.myId,
          translate
        }),
        peerId
      });

      mountHandle?.unmount();
      mountHandle = mountVueRegion({
        component: UserProfileDialog,
        mode: VueRegionMode.PURE_VAPOR,
        target: host,
        props: {
          controller,
          middleware: createMiddleware(),
          t: translate
        }
      });

      await flush();

      const snapshot = controller.getSnapshot();
      expect(snapshot.loading).toBe(false);
      expect(snapshot.isDeleted).toBe(true);
      expect(snapshot.unavailable).toBe(true);
      expect(snapshot.name).toBe('Deleted Account');
      expect(snapshot.capabilities.message).toBe(false);
      expect(snapshot.capabilities.call).toBe(false);
      expect(managers.appProfileManager.getProfileByPeerId).not.toHaveBeenCalled();

      expect(host.querySelector('[data-testid="profile-sections-loading"]')).toBeNull();
      expect(host.querySelector('.profile-name')?.textContent).toContain('Deleted Account');
      expect(host.querySelector('[data-testid="profile-unavailable-notice"]')).not.toBeNull();
      expect(host.querySelector('[data-testid="profile-primary-actions"]')).toBeNull();
    }
  });

  it('clears loading and shows Deleted/Unavailable state when getProfileByPeerId rejects with USER_ID_INVALID', async() => {
    const peerId = createPeerId(402);
    const managers = ((__m) => { mockBackend({messages: {...__m.appMessagesManager, ...(__m.appMessagesManager?.filterMessagesByInputFilterFromStorage ? {filterCachedMessages: __m.appMessagesManager.filterMessagesByInputFilterFromStorage} : {})}, account: {...__m.appNotificationsManager}, peers: {...__m.appPeersManager, ...(__m.appPeersManager?.getInputPeerById ? {resolvePeerRef: __m.appPeersManager.getInputPeerById} : {}), ...(__m.appPeersManager?.getOutputPeer ? {resolveOutputPeer: __m.appPeersManager.getOutputPeer} : {})}, profile: {...__m.appProfileManager}}); return __m; })({
      appMessagesManager: {getSearchCounters: vi.fn(() => Promise.reject({type: 'USER_ID_INVALID'}))},
      appNotificationsManager: {isPeerLocalMuted: vi.fn(() => Promise.resolve(false))},
      appPeersManager: {
        getPeer: vi.fn(() => Promise.resolve(undefined)),
        isContact: vi.fn(() => Promise.resolve(false))
      },
      appProfileManager: {getProfileByPeerId: vi.fn(() => Promise.reject({type: 'USER_ID_INVALID'}))}
    });

    const controller = createUserProfileDialogViewController({
      actionController: {},
      load: () => loadProductionUserProfileSnapshot(peerId, {
        getCachedUser: () => undefined,
        managers,
        myId: testState.eventSource.myId,
        translate
      }),
      peerId
    });

    mountHandle = mountVueRegion({
      component: UserProfileDialog,
      mode: VueRegionMode.PURE_VAPOR,
      target: host,
      props: {
        controller,
        middleware: createMiddleware(),
        t: translate
      }
    });

    await flush();

    const snapshot = controller.getSnapshot();
    expect(snapshot.loading).toBe(false);
    expect(snapshot.isDeleted).toBe(true);
    expect(snapshot.unavailable).toBe(true);
    expect(snapshot.error).toBeUndefined();
    expect(snapshot.name).toBe('Deleted Account');

    expect(host.querySelector('[data-testid="profile-sections-loading"]')).toBeNull();
    expect(host.querySelector('.profile-name')?.textContent).toContain('Deleted Account');
    expect(host.querySelector('[data-testid="profile-unavailable-notice"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="profile-load-error"]')).toBeNull();
  });

  it('handles direct load() rejection with USER_ID_INVALID in createUserProfileDialogViewController without throwing', async() => {
    const controller = createUserProfileDialogViewController({
      actionController: {},
      load: () => Promise.reject({type: 'USER_ID_INVALID'}),
      peerId: createPeerId(403)
    });

    await expect(controller.refresh()).resolves.toBeUndefined();
    expect(controller.getSnapshot()).toMatchObject({
      error: undefined,
      isDeleted: true,
      loading: false,
      unavailable: true
    });
    controller.dispose();
  });

  it('clears loading, surfaces error UI on transient failure, and recovers when Retry is clicked', async() => {
    const peerId = createPeerId(404);
    const activeUser = {
      _: 'user',
      first_name: 'Nora',
      id: 404,
      pFlags: {},
      status: {_: 'userStatusOnline'},
      username: 'nora'
    };
    let attempt = 0;
    const managers = ((__m) => { mockBackend({messages: {...__m.appMessagesManager, ...(__m.appMessagesManager?.filterMessagesByInputFilterFromStorage ? {filterCachedMessages: __m.appMessagesManager.filterMessagesByInputFilterFromStorage} : {})}, account: {...__m.appNotificationsManager}, peers: {...__m.appPeersManager, ...(__m.appPeersManager?.getInputPeerById ? {resolvePeerRef: __m.appPeersManager.getInputPeerById} : {}), ...(__m.appPeersManager?.getOutputPeer ? {resolveOutputPeer: __m.appPeersManager.getOutputPeer} : {})}, profile: {...__m.appProfileManager}}); return __m; })({
      appMessagesManager: {getSearchCounters: vi.fn(() => Promise.reject(new Error('COUNTERS_FAIL')))},
      appNotificationsManager: {isPeerLocalMuted: vi.fn(() => Promise.resolve(false))},
      appPeersManager: {
        getPeer: vi.fn(() => Promise.resolve(attempt > 1 ? activeUser : undefined)),
        isContact: vi.fn(() => Promise.resolve(true))
      },
      appProfileManager: {
        getProfileByPeerId: vi.fn(() => {
          attempt++;
          if(attempt === 1) {
            return Promise.reject(new Error('NETWORK_TIMEOUT'));
          }
          return Promise.resolve({_: 'userFull', about: 'Back online', pFlags: {}});
        })
      }
    });

    const controller = createUserProfileDialogViewController({
      actionController: {},
      load: () => loadProductionUserProfileSnapshot(peerId, {
        getCachedUser: () => (attempt > 1 ? activeUser : undefined),
        managers,
        myId: testState.eventSource.myId,
        translate
      }),
      peerId
    });

    mountHandle = mountVueRegion({
      component: UserProfileDialog,
      mode: VueRegionMode.PURE_VAPOR,
      target: host,
      props: {
        controller,
        middleware: createMiddleware(),
        t: translate
      }
    });

    await flush();

    expect(controller.getSnapshot().loading).toBe(false);
    expect(controller.getSnapshot().isDeleted).toBe(false);
    expect(controller.getSnapshot().error).toBeInstanceOf(Error);
    expect(host.querySelector('[data-testid="profile-sections-loading"]')).toBeNull();
    expect(host.querySelector('[data-testid="profile-load-error"]')).not.toBeNull();

    const retryButton = host.querySelector('[data-testid="profile-retry-button"]');
    expect(retryButton).not.toBeNull();
    retryButton.click();
    await flush();

    expect(controller.getSnapshot()).toMatchObject({
      about: 'Back online',
      error: undefined,
      isDeleted: false,
      loading: false,
      name: 'Nora',
      unavailable: false
    });
    expect(host.querySelector('[data-testid="profile-load-error"]')).toBeNull();
    expect(host.querySelector('.profile-name')?.textContent).toContain('Nora');
  });
});

describe('PeerProfile controller resilience', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    testState.cachedPeer = undefined;
    testState.cachedFullPeer = undefined;
  });

  it('marks deleted/unavailable peers cleanly without stuck loading on USER_ID_INVALID', async() => {
    const peerId = createPeerId(501);
    const managers = ((__m) => { mockBackend({payments: {...__m.appGiftsManager}, account: {...__m.appNotificationsManager}, peers: {...__m.appPeersManager, ...(__m.appPeersManager?.getInputPeerById ? {resolvePeerRef: __m.appPeersManager.getInputPeerById} : {}), ...(__m.appPeersManager?.getOutputPeer ? {resolveOutputPeer: __m.appPeersManager.getOutputPeer} : {})}, profile: {...__m.appProfileManager}, stories: {...__m.appStoriesManager, ...(__m.appStoriesManager?.report ? {reportStory: __m.appStoriesManager.report} : {}), ...(__m.appStoriesManager?.togglePinned ? {togglePinnedStory: __m.appStoriesManager.togglePinned} : {}), ...(__m.appStoriesManager?.togglePinnedToTop ? {toggleStoryPinnedToTop: __m.appStoriesManager.togglePinnedToTop} : {})}}); return __m; })({
      appGiftsManager: {getPinnedGifts: vi.fn(() => Promise.reject(new Error('GIFTS_ERR')))},
      appNotificationsManager: {isPeerLocalMuted: vi.fn(() => Promise.reject(new Error('MUTE_ERR')))},
      appPeersManager: {isContact: vi.fn(() => Promise.reject(new Error('CONTACT_ERR')))},
      appProfileManager: {getProfileByPeerId: vi.fn(() => Promise.reject({type: 'USER_ID_INVALID'}))},
      appStoriesManager: {getPeerStories: vi.fn(() => Promise.reject(new Error('STORIES_ERR')))}
    });

    const controller = createPeerProfileController({peerId}, {
      eventSource: testState.eventSource,
      fullPeerAccessor: Object.assign(() => undefined, {subscribe: () => () => {}}),
      managers,
      myId: testState.eventSource.myId,
      peerAccessor: Object.assign(() => undefined, {subscribe: () => () => {}})
    });

    await expect(controller.refresh()).resolves.toBeUndefined();
    const snapshot = controller.getSnapshot();
    expect(snapshot.loading).toBe(false);
    expect(snapshot.isDeleted).toBe(true);
    expect(snapshot.unavailable).toBe(true);
    expect(snapshot.error).toBeUndefined();
    expect(snapshot.capabilities.message).toBe(false);
    expect(snapshot.capabilities.call).toBe(false);
    controller.dispose();
  });

  it('never gets stuck loading when auxiliary RPCs fail on a valid peer', async() => {
    const peerId = createPeerId(502);
    const peer = {
      _: 'user',
      first_name: 'Sam',
      id: 502,
      pFlags: {bot: true},
      username: 'sambot'
    };
    const fullPeer = {
      _: 'userFull',
      about: 'Helpful bot',
      pFlags: {},
      stargifts_count: 2
    };
    testState.cachedPeer = peer;
    testState.cachedFullPeer = fullPeer;
    const managers = ((__m) => { mockBackend({bots: {...__m.appBotsManager}, payments: {...__m.appGiftsManager}, account: {...__m.appNotificationsManager}, peers: {...__m.appPeersManager, ...(__m.appPeersManager?.getInputPeerById ? {resolvePeerRef: __m.appPeersManager.getInputPeerById} : {}), ...(__m.appPeersManager?.getOutputPeer ? {resolveOutputPeer: __m.appPeersManager.getOutputPeer} : {})}, profile: {...__m.appProfileManager}, stories: {...__m.appStoriesManager, ...(__m.appStoriesManager?.report ? {reportStory: __m.appStoriesManager.report} : {}), ...(__m.appStoriesManager?.togglePinned ? {togglePinnedStory: __m.appStoriesManager.togglePinned} : {}), ...(__m.appStoriesManager?.togglePinnedToTop ? {toggleStoryPinnedToTop: __m.appStoriesManager.togglePinnedToTop} : {})}}); return __m; })({
      appBotsManager: {getBotRecommendations: vi.fn(() => Promise.reject(new Error('BOT_REC_FAIL')))},
      appGiftsManager: {getPinnedGifts: vi.fn(() => Promise.reject(new Error('GIFTS_FAIL')))},
      appNotificationsManager: {isPeerLocalMuted: vi.fn(() => Promise.reject(new Error('MUTE_FAIL')))},
      appPeersManager: {isContact: vi.fn(() => Promise.reject(new Error('CONTACT_FAIL')))},
      appProfileManager: {getProfileByPeerId: vi.fn(() => Promise.resolve(fullPeer))},
      appStoriesManager: {getPeerStories: vi.fn(() => Promise.reject(new Error('STORIES_FAIL')))}
    });

    const controller = createPeerProfileController({peerId}, {
      eventSource: testState.eventSource,
      fullPeerAccessor: Object.assign(() => fullPeer, {subscribe: () => () => {}}),
      managers,
      myId: testState.eventSource.myId,
      peerAccessor: Object.assign(() => peer, {subscribe: () => () => {}})
    });

    await expect(controller.refresh()).resolves.toBeUndefined();
    const snapshot = controller.getSnapshot();
    expect(snapshot.loading).toBe(false);
    expect(snapshot.name).toBe('Sam');
    expect(snapshot.about).toBe('Helpful bot');
    expect(snapshot.error).toBeUndefined();
    expect(snapshot.isDeleted).toBe(false);
    controller.dispose();
  });

  it('surfaces transient errors and recovers on refresh()', async() => {
    const peerId = createPeerId(503);
    let fail = true;
    const peer = {_: 'user', first_name: 'Lia', id: 503, pFlags: {}};
    const managers = ((__m) => { mockBackend({account: {...__m.appNotificationsManager}, peers: {...__m.appPeersManager, ...(__m.appPeersManager?.getInputPeerById ? {resolvePeerRef: __m.appPeersManager.getInputPeerById} : {}), ...(__m.appPeersManager?.getOutputPeer ? {resolveOutputPeer: __m.appPeersManager.getOutputPeer} : {})}, profile: {...__m.appProfileManager}, stories: {...__m.appStoriesManager, ...(__m.appStoriesManager?.report ? {reportStory: __m.appStoriesManager.report} : {}), ...(__m.appStoriesManager?.togglePinned ? {togglePinnedStory: __m.appStoriesManager.togglePinned} : {}), ...(__m.appStoriesManager?.togglePinnedToTop ? {toggleStoryPinnedToTop: __m.appStoriesManager.togglePinnedToTop} : {})}}); return __m; })({
      appNotificationsManager: {isPeerLocalMuted: vi.fn(() => Promise.resolve(false))},
      appPeersManager: {isContact: vi.fn(() => Promise.resolve(false))},
      appProfileManager: {
        getProfileByPeerId: vi.fn(() => {
          if(fail) return Promise.reject(new Error('TEMP_OFFLINE'));
          return Promise.resolve({_: 'userFull', about: 'Recovered', pFlags: {}});
        })
      },
      appStoriesManager: {getPeerStories: vi.fn(() => Promise.resolve({stories: []}))}
    });

    const controller = createPeerProfileController({peerId}, {
      eventSource: testState.eventSource,
      fullPeerAccessor: Object.assign(() => undefined, {subscribe: () => () => {}}),
      managers,
      myId: testState.eventSource.myId,
      peerAccessor: Object.assign(() => peer, {subscribe: () => () => {}})
    });

    await controller.refresh();
    expect(controller.getSnapshot().loading).toBe(false);
    expect(controller.getSnapshot().error).toBeInstanceOf(Error);
    expect(controller.getSnapshot().isDeleted).toBe(false);

    fail = false;
    await controller.refresh();
    expect(controller.getSnapshot().loading).toBe(false);
    expect(controller.getSnapshot().error).toBeUndefined();
    expect(controller.getSnapshot().about).toBe('Recovered');
    controller.dispose();
  });
});

describe('PrivacyAndSecurity controller error hardening', () => {
  it('always clears loading when load() fails without rejecting unhandled', async() => {
    const controller = createPrivacyAndSecurityController({
      managers: ((__m) => { mockBackend({privacy: {...__m.appPrivacyManager, ...__m.passwordManager, ...(__m.passwordManager?.check ? {checkPassword: __m.passwordManager.check} : {}), ...(__m.passwordManager?.getInputCheckPassword ? {buildPasswordCheck: __m.passwordManager.getInputCheckPassword} : {}), ...(__m.passwordManager?.getState ? {getPasswordState: __m.passwordManager.getState} : {}), ...(__m.passwordManager?.requestRecovery ? {requestPasswordRecovery: __m.passwordManager.requestRecovery} : {}), ...(__m.passwordManager?.updateSettings ? {updatePasswordSettings: __m.passwordManager.updateSettings} : {})}, settings: {...__m.appStateManager}, users: {...__m.appUsersManager, ...(__m.appUsersManager?.getApiUsers ? {fetchUsers: __m.appUsersManager.getApiUsers} : {}), ...(__m.appUsersManager?.getUserInput ? {resolveUserRef: __m.appUsersManager.getUserInput} : {})}}); return __m; })({
        appPrivacyManager: {
          getContentSettings: vi.fn(() => Promise.reject(new Error('PRIVACY_FAIL'))),
          getDefaultAutoDeletePeriod: vi.fn(() => Promise.resolve(0)),
          getPrivacy: vi.fn(() => Promise.reject(new Error('ROW_FAIL')))
        },
        appStateManager: {getState: vi.fn(() => Promise.resolve({}))},
        appUsersManager: {getBlocked: vi.fn(() => Promise.resolve({count: 0, peerIds: []}))},
        passwordManager: {getState: vi.fn(() => Promise.resolve({pFlags: {}}))}
      }),
      payload: {
        appConfig: {},
        globalPrivacy: {pFlags: {}},
        webAuthorizations: []
      },
      premium: false
    });

    await expect(controller.load()).resolves.toBeUndefined();
    expect(controller.getSnapshot().loading).toBe(false);
    controller.dispose();
  });
});
