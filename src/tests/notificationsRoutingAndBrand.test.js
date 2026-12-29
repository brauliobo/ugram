import fs from 'node:fs';
import path from 'node:path';
import {runInNewContext} from 'node:vm';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {
  BRAND_FAVICON_PATH,
  BRAND_ICON_PATH,
  BRAND_LATTICE_CELLS,
  BRAND_LOGO_SVG_PATH,
  BRAND_NAME,
  BRAND_NOTIFICATION_BADGE_PATH,
  BRAND_NOTIFICATION_ICON_PATH
} from '@config/brand';
import {
  NOTIFICATION_BADGE_PATH,
  NOTIFICATION_ICON_PATH
} from '@config/notifications';

const ROOT_DIR = process.cwd();
const {
  configureDefaultSession,
  SERVICE_INTERNAL_CHANNELS,
  SERVICE_NOTIFICATION_HOOK_SCRIPT
} = require(path.join(ROOT_DIR, 'electron/multimodalShell.js'));
const servicePreloadSource = fs.readFileSync(
  path.join(ROOT_DIR, 'electron/servicePreload.js'),
  'utf8'
);

vi.mock('@components/appNavigationController', () => ({
  default: {focus: vi.fn()}
}));
vi.mock('@components/wrappers/getPeerTitle', () => ({
  default: vi.fn(async() => 'Alice')
}));
vi.mock('@components/wrappers/messageForReply', () => ({
  default: vi.fn(async() => 'Hello')
}));
vi.mock('@components/passcodeLock/passcodeLockScreenController', () => ({
  default: {getIsLocked: () => false}
}));
vi.mock('@lib/appImManager', () => ({
  default: {
    setInnerPeer:       vi.fn(),
    openStoriesForPeer: vi.fn()
  }
}));
vi.mock('@lib/apiManagerProxy', () => ({
  default: {
    hasTabOpenFor:     vi.fn(() => false),
    pushSingleManager: {
      isRegistered:     vi.fn(async() => false),
      registerDevice:   vi.fn(),
      unregisterDevice: vi.fn(),
      decryptPush:      vi.fn()
    },
    serviceMessagePort: {invoke: vi.fn()},
    setInterval:        vi.fn(),
    clearInterval:      vi.fn()
  }
}));
vi.mock('@lib/commonStateStorage', () => ({
  default: {
    get: vi.fn(async() => ({})),
    set: vi.fn(async() => {})
  }
}));
vi.mock('@lib/getProxiedManagers', () => ({
  createProxiedManagersForAccount: vi.fn()
}));
vi.mock('@lib/accounts/accountController', () => ({
  default: {getTotalAccounts: vi.fn(async() => 1)}
}));
vi.mock('@helpers/createNotificationImage', () => ({
  default: vi.fn(async() => '')
}));
vi.mock('@lib/singleInstance', () => ({
  default: {addEventListener: vi.fn()}
}));
vi.mock('@lib/rootScope', () => ({
  default: {
    addEventListener: vi.fn(),
    dispatchEvent:    vi.fn(),
    managers:         {}
  }
}));
vi.mock('@lib/webPushApiManager', () => ({
  default: {
    isAvailable:                   false,
    addEventListener:              vi.fn(),
    setSettings:                   vi.fn(),
    start:                         vi.fn(),
    hidePushNotifications:         vi.fn(),
    ignorePushByMid:               vi.fn(),
    setLocalNotificationsDisabled: vi.fn()
  }
}));
vi.mock('@stores/appSettings', () => ({
  appSettings:    {ugram: {filters: {enabled: false, rules: []}}},
  useAppSettings: () => [{notifications: {desktop: true, sound: false, volume: 0, novibrate: true, push: false}}]
}));

describe('Notifications routing and Ugram Pixel Lattice brand consolidation', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('wires defaultSession permission configuration in electron/main.js before window creation', () => {
    const mainSource = fs.readFileSync(path.join(ROOT_DIR, 'electron/main.js'), 'utf8');
    const configIdx = mainSource.indexOf('configureDefaultSession(session.defaultSession');
    const createWinIdx = mainSource.indexOf('await createMainWindow()');

    expect(configIdx).toBeGreaterThan(-1);
    expect(createWinIdx).toBeGreaterThan(configIdx);

    const ses = {
      setPermissionRequestHandler: vi.fn(),
      setPermissionCheckHandler:   vi.fn()
    };
    configureDefaultSession(ses, {isAllowedOrigin: (origin) => origin.startsWith('ugram://app')});

    const req = ses.setPermissionRequestHandler.mock.calls[0][0];
    const check = ses.setPermissionCheckHandler.mock.calls[0][0];

    const cb = vi.fn();
    req({}, 'notifications', cb, {requestingUrl: 'https://any-site.example.com/'});
    expect(cb).toHaveBeenCalledWith(true);
    expect(check({}, 'notifications', 'https://any-site.example.com')).toBe(true);
  });

  it('clicks on a Telegram desktop notification focus Telegram workspace and invoke data.onclick', async() => {
    const {UiNotificationsManager} = await import('@lib/uiNotificationsManager');
    const appNavigationController = (await import('@components/appNavigationController')).default;

    const focusWorkspace = vi.fn(() => Promise.resolve());
    window.electronHelpers = {
      multimodal: {focusWorkspace}
    };

    const createdNotifications = [];
    class MockNotification {
      static permission = 'granted';
      constructor(title, options) {
        this.title = title;
        this.options = options;
        this.close = vi.fn();
        createdNotifications.push(this);
      }
    }
    const origNotification = window.Notification;
    window.Notification = MockNotification;

    try {
      const manager = new UiNotificationsManager();
      manager.stopped = false;
      manager.notificationsUiSupport = true;
      manager.notificationsShown = {};
      manager.notificationIndex = 0;
      manager.soundsPlayed = {};
      manager.appSettings = {notifications: {desktop: true, sound: false, volume: 0, novibrate: true}};
      manager.log = Object.assign(vi.fn(), {warn: vi.fn(), error: vi.fn()});
      manager.addPendingNotification = vi.fn();
      manager.toggleToggler = vi.fn();
      manager.clear = vi.fn();

      const openExactMessage = vi.fn();
      await manager.notify(
        {
          title:   'Alice',
          message: 'Meet at 5pm?',
          tag:     'u123',
          onclick: openExactMessage
        },
        {accountNumber: 1, custom: {peerId: '123', msg_id: '456'}}
      );

      expect(createdNotifications).toHaveLength(1);
      expect(createdNotifications[0].options.icon).toBe(BRAND_NOTIFICATION_ICON_PATH);
      expect(createdNotifications[0].options.badge).toBe(BRAND_NOTIFICATION_BADGE_PATH);

      createdNotifications[0].onclick();

      expect(createdNotifications[0].close).toHaveBeenCalledOnce();
      expect(focusWorkspace).toHaveBeenCalledWith('telegram', '1');
      expect(appNavigationController.focus).toHaveBeenCalledOnce();
      expect(openExactMessage).toHaveBeenCalledOnce();

      // Also verify fallback to switchMode('telegram') when focusWorkspace is absent
      const switchMode = vi.fn(() => Promise.resolve());
      window.electronHelpers = {multimodal: {switchMode}};
      const secondClick = vi.fn();
      await manager.notify(
        {
          title:   'Bob',
          message: 'Ping',
          tag:     'u456',
          onclick: secondClick
        },
        {accountNumber: 1, custom: {peerId: '456', msg_id: '789'}}
      );
      createdNotifications[1].onclick();
      expect(switchMode).toHaveBeenCalledWith('telegram');
      expect(secondClick).toHaveBeenCalledOnce();
    } finally {
      window.Notification = origNotification;
      delete window.electronHelpers;
    }
  });

  it('wraps external service Notification clicks and relays them via servicePreload IPC', () => {
    const listeners = new Map();
    const sentIpc = [];

    class FakeNotification {
      static permission = 'granted';
      static requestPermission() {
        return Promise.resolve('granted');
      }
      constructor(title, options) {
        this.title = title;
        this.options = options;
        this._listeners = new Map();
        this.onclick = null;
      }
      addEventListener(type, fn) {
        if(!this._listeners.has(type)) {
          this._listeners.set(type, new Set());
        }
        this._listeners.get(type).add(fn);
      }
      dispatchClick() {
        if(typeof this.onclick === 'function') {
          this.onclick({});
        }
        for(const fn of this._listeners.get('click') || []) {
          fn({});
        }
      }
    }

    const fakeWindow = {
      Notification:     FakeNotification,
      location:         {href: 'https://web.whatsapp.com/', origin: 'https://web.whatsapp.com', pathname: '/'},
      addEventListener: (type, fn) => {
        if(!listeners.has(type)) {
          listeners.set(type, new Set());
        }
        listeners.get(type).add(fn);
      },
      postMessage: (data) => {
        for(const fn of listeners.get('message') || []) {
          fn({source: fakeWindow, data});
        }
      }
    };

    // Load servicePreload relay into the same fake window context
    const fakeModule = {exports: {}};
    runInNewContext(servicePreloadSource, {
      window:      fakeWindow,
      document:    {readyState: 'complete', title: 'WhatsApp', addEventListener: vi.fn(), querySelectorAll: () => []},
      setInterval: vi.fn(),
      setTimeout:  vi.fn(),
      module:      fakeModule,
      exports:     fakeModule.exports,
      require:     () => ({
        ipcRenderer: {
          send: (...args) => sentIpc.push(args),
          on:   vi.fn()
        }
      })
    });

    // Inject main-world Notification hook twice (verifying idempotency)
    runInNewContext(SERVICE_NOTIFICATION_HOOK_SCRIPT, {window: fakeWindow, Proxy, Reflect, Object});
    runInNewContext(SERVICE_NOTIFICATION_HOOK_SCRIPT, {window: fakeWindow, Proxy, Reflect, Object});

    expect(fakeWindow.__ugramNotifHooked).toBe(true);
    expect(fakeWindow.Notification.permission).toBe('granted');
    expect(typeof fakeWindow.Notification.requestPermission).toBe('function');

    const pageOnClick = vi.fn();
    const notif = new fakeWindow.Notification('WhatsApp', {body: 'New message'});
    expect(notif instanceof FakeNotification).toBe(true);
    notif.onclick = pageOnClick;

    notif.dispatchClick();

    expect(pageOnClick).toHaveBeenCalledOnce();
    expect(sentIpc).toContainEqual([SERVICE_INTERNAL_CHANNELS.notificationClick]);
  });

  it('consolidates 12-pixel-lattice.svg across brand config, generated assets, index.html, and shell.html', () => {
    expect(BRAND_NAME).toBe('Ugram');
    expect(BRAND_LOGO_SVG_PATH).toBe('assets/img/ugram-logo.svg');
    expect(BRAND_ICON_PATH).toBe('assets/img/android-chrome-192x192.png');
    expect(BRAND_FAVICON_PATH).toBe('assets/img/favicon-32x32.png');
    expect(NOTIFICATION_ICON_PATH).toBe(BRAND_NOTIFICATION_ICON_PATH);
    expect(NOTIFICATION_BADGE_PATH).toBe(BRAND_NOTIFICATION_BADGE_PATH);
    expect(BRAND_LATTICE_CELLS).toHaveLength(11);

    const referenceSvg = fs.readFileSync(path.join(ROOT_DIR, 'docs/brand/logos/12-pixel-lattice.svg'), 'utf8').trim();
    const canonicalSvg = fs.readFileSync(path.join(ROOT_DIR, 'docs/brand/ugram-logo.svg'), 'utf8').trim();
    const publicSvg = fs.readFileSync(path.join(ROOT_DIR, 'public/assets/img/ugram-logo.svg'), 'utf8').trim();

    expect(canonicalSvg).toBe(referenceSvg);
    expect(publicSvg).toBe(referenceSvg);

    const requiredAssets = [
      'public/assets/img/ugram-logo.svg',
      'public/assets/img/logo.svg',
      'public/assets/img/logo_filled.svg',
      'public/assets/img/logo_padded.svg',
      'public/assets/img/logo_plain.svg',
      'public/assets/img/safari-pinned-tab.svg',
      'public/assets/img/favicon-16x16.png',
      'public/assets/img/favicon-32x32.png',
      'public/assets/img/favicon-194x194.png',
      'public/assets/img/favicon.ico',
      'public/assets/img/favicon_unread.ico',
      'public/assets/img/apple-touch-icon.png',
      'public/assets/img/android-chrome-192x192.png',
      'public/assets/img/android-chrome-512x512.png',
      'public/assets/img/logo_512.png',
      'public/assets/img/logo_filled_rounded.png'
    ];
    for(const relPath of requiredAssets) {
      const stat = fs.statSync(path.join(ROOT_DIR, relPath));
      expect(stat.size, `${relPath} should be non-empty`).toBeGreaterThan(0);
    }

    const indexHtml = fs.readFileSync(path.join(ROOT_DIR, 'index.html'), 'utf8');
    expect(indexHtml).toContain('<link rel="icon" type="image/svg+xml" href="assets/img/ugram-logo.svg">');
    expect(indexHtml).toContain('<g id="logo" transform="scale(0.3125)">');
    expect(indexHtml).toContain('fill="#10B981"');
    // Ensure legacy Telegram paper-plane #logo path is gone
    expect(indexHtml).not.toContain('M80,0 C124.18278');

    const shellHtml = fs.readFileSync(path.join(ROOT_DIR, 'shell.html'), 'utf8');
    expect(shellHtml).toContain('<link rel="icon" type="image/svg+xml" href="assets/img/ugram-logo.svg">');
    expect(shellHtml).toContain('<link rel="icon" type="image/png" sizes="32x32" href="assets/img/favicon-32x32.png">');
  });
});
