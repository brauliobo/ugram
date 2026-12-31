import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {registerPlatformAdapter, resetPlatformAdapter} from '@/ugram/platform';

const accountDataBySlot = {
  1: {userId: 1001},
  2: {},
  3: {userId: 3003},
  4: {}
};

const currentAccountMock = {value: 1};
const rootScopeListeners = new Map();

vi.mock('@components/appNavigationController', () => ({
  default: {focus: vi.fn()}
}));
vi.mock('@components/wrappers/getPeerTitle', () => ({
  default: vi.fn(async() => 'Alice')
}));
vi.mock('@components/wrappers/messageForReply', () => ({
  default: vi.fn(async() => 'Hello from Account 2')
}));
vi.mock('@components/passcodeLock/passcodeLockScreenController', () => ({
  default: {getIsLocked: () => false}
}));
vi.mock('@lib/appImManager', () => ({
  default: {
    setInnerPeer: vi.fn(),
    openStoriesForPeer: vi.fn()
  }
}));
vi.mock('@lib/accounts/getCurrentAccount', () => ({
  getCurrentAccount: () => currentAccountMock.value
}));
vi.mock('@lib/accounts/accountController', () => ({
  default: {
    get: vi.fn(async(slot) => accountDataBySlot[slot] || {}),
    getTotalAccounts: vi.fn(async() => Object.values(accountDataBySlot).filter((d) => Boolean(d?.userId)).length)
  }
}));
vi.mock('@backend', () => ({
  default: {
    settings: {getState: vi.fn(async() => ({}))},
    forAccount: vi.fn((accountNumber) => ({
      session: {attachUpdates: vi.fn()},
      peers: {
        getPeerString: vi.fn(async(peerId) => `u${peerId}`),
        isForum: vi.fn(async() => false)
      },
      messages: {
        isMessageUnread: vi.fn(async() => true)
      },
      users: {
        getSelf: vi.fn(async() => ({id: 9000 + accountNumber, first_name: `Acc${accountNumber}`}))
      }
    }))
  }
}));
vi.mock('@lib/apiManagerProxy', () => ({
  default: {
    hasTabOpenFor: vi.fn(() => false),
    pushSingleManager: {
      isRegistered: vi.fn(async() => false),
      registerDevice: vi.fn(),
      unregisterDevice: vi.fn(),
      decryptPush: vi.fn()
    },
    serviceMessagePort: {invoke: vi.fn()},
    setInterval: vi.fn(),
    clearInterval: vi.fn()
  }
}));
vi.mock('@lib/commonStateStorage', () => ({
  default: {
    get: vi.fn(async() => ({})),
    set: vi.fn(async() => {})
  }
}));
vi.mock('@helpers/createNotificationImage', () => ({
  default: vi.fn(async() => '')
}));
vi.mock('@lib/singleInstance', () => ({
  default: {addEventListener: vi.fn()}
}));
vi.mock('@lib/rootScope', () => ({
  default: {
    addEventListener: vi.fn((name, fn) => {
      if(!rootScopeListeners.has(name)) {
        rootScopeListeners.set(name, []);
      }
      rootScopeListeners.get(name).push(fn);
    }),
    dispatchEvent: vi.fn(),
    managers: {
      appStateManager: {getState: vi.fn(async() => ({}))}
    }
  }
}));
vi.mock('@lib/webPushApiManager', () => ({
  default: {
    isAvailable: false,
    addEventListener: vi.fn(),
    setSettings: vi.fn(),
    start: vi.fn(),
    hidePushNotifications: vi.fn(),
    ignorePushByMid: vi.fn(),
    setLocalNotificationsDisabled: vi.fn()
  }
}));
vi.mock('@stores/appSettings', () => ({
  appSettings: {ugram: {filters: {enabled: false, rules: []}}},
  useAppSettings: () => [{notifications: {desktop: true, sound: false, volume: 0, novibrate: true, push: false}}]
}));

describe('Multi-account Telegram notifications', () => {
  let origNotification;
  let origBroadcastChannel;

  beforeEach(() => {
    resetPlatformAdapter();
    currentAccountMock.value = 1;
    accountDataBySlot[1] = {userId: 1001};
    accountDataBySlot[2] = {};
    accountDataBySlot[3] = {userId: 3003};
    accountDataBySlot[4] = {};
    rootScopeListeners.clear();
    origNotification = window.Notification;
    origBroadcastChannel = globalThis.BroadcastChannel;
  });

  afterEach(() => {
    resetPlatformAdapter();
    window.Notification = origNotification;
    globalThis.BroadcastChannel = origBroadcastChannel;
    vi.restoreAllMocks();
  });

  it('start() detects all signed-in slots (including non-contiguous 1 & 3) and calls warmTelegramAccounts([1, 3])', async() => {
    const warmTelegramAccounts = vi.fn(async() => ({warmedAccounts: [1, 3]}));
    registerPlatformAdapter({
      id: 'electron',
      os: 'linux',
      isNative: true,
      isDesktop: true,
      multimodal: {
        getState: vi.fn(async() => ({activeMode: 'telegram'})),
        switchMode: vi.fn(async() => ({})),
        warmTelegramAccounts
      }
    });

    const {UiNotificationsManager} = await import('@lib/uiNotificationsManager');
    const manager = new UiNotificationsManager();
    manager.stopped = true;
    manager.accounts = new Map();
    manager.clearPendingNotifications = vi.fn();

    await manager.start();

    expect([...manager.accounts.keys()]).toEqual([1, 3]);
    expect(warmTelegramAccounts).toHaveBeenCalledOnce();
    expect(warmTelegramAccounts).toHaveBeenCalledWith([1, 3]);
  });

  it('clear(1) closes ONLY Account 1 notifications and preserves Account 2 notifications', async() => {
    const {UiNotificationsManager} = await import('@lib/uiNotificationsManager');
    const manager = new UiNotificationsManager();
    manager.stopped = false;
    manager.notificationsUiSupport = true;
    manager.notificationsShown = {};
    manager.notificationAccountByKey = {};
    manager.notificationIndex = 0;
    manager.soundsPlayed = {};
    manager.accounts = new Map();
    manager.appSettings = {notifications: {desktop: true, sound: false, volume: 0, novibrate: true}};
    manager.log = Object.assign(vi.fn(), {warn: vi.fn(), error: vi.fn()});
    manager.addPendingNotification = vi.fn();
    manager.clearPendingNotifications = vi.fn();
    manager.toggleToggler = vi.fn();

    const created = [];
    class MockNotification {
      static permission = 'granted';
      constructor(title, options) {
        this.title = title;
        this.options = options;
        this.data = options?.data;
        this.tag = options?.tag;
        this.close = vi.fn();
        created.push(this);
      }
    }
    window.Notification = MockNotification;

    await manager.notify({key: 'msg_1_100_10', title: 'Alice', message: 'Hi 1', tag: 'u100'}, {accountNumber: 1});
    await manager.notify({key: 'msg_2_200_20', title: 'Bob', message: 'Hi 2', tag: 'u200'}, {accountNumber: 2});

    expect(created).toHaveLength(2);
    const [notif1, notif2] = created;

    manager.clear(1);

    expect(notif1.close).toHaveBeenCalledOnce();
    expect(notif2.close).not.toHaveBeenCalled();
    expect(manager.notificationsShown['msg_1_100_10']).toBeUndefined();
    expect(manager.notificationsShown['msg_2_200_20']).toBe(notif2);
    expect(manager.clearPendingNotifications).toHaveBeenCalledWith(1);

    // clear(undefined) closes all remaining notifications
    manager.clear();
    expect(notif2.close).toHaveBeenCalledOnce();
    expect(Object.keys(manager.notificationsShown)).toEqual([]);
  });

  it('clicking an Account 2 notification switches in-app via focusWorkspace("telegram", "2") and BroadcastChannel instead of openExternal', async() => {
    const focusWorkspace = vi.fn(async() => ({activeMode: 'telegram'}));
    const openExternal = vi.fn();
    registerPlatformAdapter({
      id: 'electron',
      os: 'linux',
      isNative: true,
      isDesktop: true,
      shell: {openExternal},
      multimodal: {
        getState: vi.fn(async() => ({activeMode: 'telegram'})),
        switchMode: vi.fn(async() => ({})),
        focusWorkspace
      }
    });

    const broadcasted = [];
    class MockBroadcastChannel {
      constructor(name) {
        this.name = name;
      }
      postMessage(payload) {
        broadcasted.push({channel: this.name, payload});
      }
      close() {}
    }
    globalThis.BroadcastChannel = MockBroadcastChannel;

    const created = [];
    class MockNotification {
      static permission = 'granted';
      constructor(title, options) {
        this.title = title;
        this.options = options;
        this.data = options?.data;
        this.tag = options?.tag;
        this.close = vi.fn();
        created.push(this);
      }
    }
    window.Notification = MockNotification;

    const {NOTIFICATION_OPEN_CHANNEL_NAME, UiNotificationsManager} = await import('@lib/uiNotificationsManager');
    const manager = new UiNotificationsManager();
    manager.stopped = false;
    manager.notificationsUiSupport = true;
    manager.notificationsShown = {};
    manager.notificationAccountByKey = {};
    manager.notificationIndex = 0;
    manager.soundsPlayed = {};
    manager.accounts = new Map();
    manager.appSettings = {notifications: {desktop: true, sound: false, volume: 0, novibrate: true}};
    manager.log = Object.assign(vi.fn(), {warn: vi.fn(), error: vi.fn()});
    manager.addPendingNotification = vi.fn();
    manager.clearPendingNotifications = vi.fn();
    manager.toggleToggler = vi.fn();

    await manager.buildNotification({
      message: {_: 'message', peerId: 222, fromId: 222, mid: 777, message: 'Ping from Acc2', pFlags: {unread: true}},
      fwdCount: 0,
      peerTypeNotifySettings: {show_previews: true},
      isOtherTabActive: true,
      accountNumber: 2
    });

    expect(created).toHaveLength(1);
    created[0].onclick();

    expect(focusWorkspace).toHaveBeenCalledOnce();
    expect(focusWorkspace).toHaveBeenCalledWith('telegram', '2');
    expect(openExternal).not.toHaveBeenCalled();
    expect(broadcasted).toEqual([{
      channel: NOTIFICATION_OPEN_CHANNEL_NAME,
      payload: {
        accountNumber: 2,
        peerId: 222,
        lastMsgId: 777,
        threadId: undefined
      }
    }]);

    // When desktop multimodal is absent (web fallback), clicking Account 2 notification falls back to openExternal
    resetPlatformAdapter();
    const webOpenExternal = vi.fn();
    registerPlatformAdapter({
      id: 'web',
      os: 'web',
      isNative: false,
      isDesktop: false,
      shell: {openExternal: webOpenExternal}
    });

    await manager.buildNotification({
      message: {_: 'message', peerId: 333, fromId: 333, mid: 888, message: 'Web fallback', pFlags: {unread: true}},
      fwdCount: 0,
      peerTypeNotifySettings: {show_previews: true},
      isOtherTabActive: true,
      accountNumber: 2
    });
    expect(created).toHaveLength(2);
    created[1].onclick();
    expect(webOpenExternal).toHaveBeenCalledOnce();
    expect(String(webOpenExternal.mock.calls[0][0])).toContain('account=2');
  });

  it('account_logged_in pre-warms the newly signed-in Telegram slot', async() => {
    const warmTelegramAccounts = vi.fn(async() => ({warmedAccounts: [4]}));
    registerPlatformAdapter({
      id: 'electron',
      os: 'linux',
      isNative: true,
      isDesktop: true,
      multimodal: {
        getState: vi.fn(async() => ({activeMode: 'telegram'})),
        switchMode: vi.fn(async() => ({})),
        warmTelegramAccounts
      }
    });

    const {UiNotificationsManager} = await import('@lib/uiNotificationsManager');
    const manager = new UiNotificationsManager();
    manager.start = vi.fn();
    manager.updateLocalSettings = vi.fn();
    manager.constructAndStartAll();

    const loggedInHandlers = rootScopeListeners.get('account_logged_in') || [];
    expect(loggedInHandlers.length).toBeGreaterThan(0);
    loggedInHandlers[loggedInHandlers.length - 1]({accountNumber: 4});

    expect(manager.accounts.has(4)).toBe(true);
    expect(warmTelegramAccounts).toHaveBeenCalledWith([4]);
  });
});
