// @vitest-environment node

import {EventEmitter} from 'node:events';
import {mkdtemp, readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {describe, expect, it, vi} from 'vitest';

const {
  clampBounds,
  computeCleanUserAgent,
  configureDefaultSession,
  createMultimodalShell,
  DEFAULT_ACCOUNT_ID,
  getServicePartition,
  isAllowedServiceUrl,
  makeViewKey,
  MAX_CONSOLE_ENTRIES,
  MULTIMODAL_CHANNELS,
  SERVICE_INTERNAL_CHANNELS,
  SERVICE_NOTIFICATION_HOOK_SCRIPT
} = require('./multimodalShell');
const {VALID_SHARE_TARGETS} = require('./multimodalConstants');

function createMockWebContents(initialUrl = '') {
  const emitter = new EventEmitter();
  let currentUrl = initialUrl;
  let currentTitle = 'Mock';
  let destroyed = false;
  let audioMuted = false;

  const wc = Object.assign(emitter, {
    loadURL:              vi.fn(async(url) => {
      currentUrl = url;
    }),
    reload:               vi.fn(),
    reloadIgnoringCache:  vi.fn(),
    getURL:               vi.fn(() => currentUrl),
    getTitle:             vi.fn(() => currentTitle),
    isLoading:            vi.fn(() => false),
    isDestroyed:          vi.fn(() => destroyed),
    setUserAgent:            vi.fn(),
    setBackgroundThrottling: vi.fn(),
    setAudioMuted:           vi.fn((muted) => {
      audioMuted = !!muted;
    }),
    isAudioMuted:         () => audioMuted,
    setWindowOpenHandler: vi.fn(),
    executeJavaScript:    vi.fn(async(code) => `eval:${code}`),
    openDevTools:         vi.fn(),
    inspectElement:       vi.fn(),
    focus:                vi.fn(),
    send:                 vi.fn(),
    close:                vi.fn(() => {
      destroyed = true;
    }),
    navigationHistory: {
      canGoBack:    vi.fn(() => true),
      canGoForward: vi.fn(() => false),
      goBack:       vi.fn(),
      goForward:    vi.fn()
    }
  });

  wc._setTitle = (title) => {
    currentTitle = title;
  };

  return wc;
}

function createHarness(options = {}) {
  const mainWebContents = createMockWebContents('http://localhost:18180/');
  const childViews = [];
  const mainWindow = {
    isDestroyed:      vi.fn(() => false),
    isMinimized:      vi.fn(() => false),
    isVisible:        vi.fn(() => true),
    restore:          vi.fn(),
    show:             vi.fn(),
    focus:            vi.fn(),
    getContentBounds: vi.fn(() => ({x: 0, y: 0, width: 1280, height: 860})),
    setTitle:         vi.fn(),
    webContents:      mainWebContents,
    contentView:      {
      addChildView:    vi.fn((view) => childViews.push(view)),
      removeChildView: vi.fn((view) => {
        const idx = childViews.indexOf(view);
        if(idx !== -1) childViews.splice(idx, 1);
      })
    }
  };

  const createdViews = [];
  class MockWebContentsView {
    constructor(opts) {
      this.options = opts;
      this.webContents = createMockWebContents();
      this.bounds = {x: 0, y: 0, width: 0, height: 0};
      this.visible = false;
      this.setBounds = vi.fn((rect) => {
        this.bounds = rect;
      });
      this.setVisible = vi.fn((vis) => {
        this.visible = vis;
      });
      this.setBackgroundColor = vi.fn();
      createdViews.push(this);
    }
  }

  const partitionSessions = new Map();
  const session = {
    defaultSession: {
      getUserAgent: () => 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Ugram/1.0.0 Chrome/136.0.0.0 Electron/42.5.0 Safari/537.36'
    },
    fromPartition: vi.fn((partition) => {
      if(!partitionSessions.has(partition)) {
        const ses = {
          partition,
          setUserAgent:                  vi.fn(),
          setPermissionRequestHandler:   vi.fn(),
          setPermissionCheckHandler:     vi.fn(),
          setDisplayMediaRequestHandler: vi.fn()
        };
        partitionSessions.set(partition, ses);
      }
      return partitionSessions.get(partition);
    })
  };

  const menuTemplates = [];
  const Menu = {
    buildFromTemplate: vi.fn((template) => {
      menuTemplates.push(template);
      return {popup: vi.fn()};
    })
  };

  const ipcHandlers = new Map();
  const ipcListeners = new Map();
  const ipcMain = {
    handle:         vi.fn((channel, fn) => ipcHandlers.set(channel, fn)),
    removeHandler:  vi.fn((channel) => ipcHandlers.delete(channel)),
    on:             vi.fn((channel, fn) => ipcListeners.set(channel, fn)),
    removeListener: vi.fn((channel) => ipcListeners.delete(channel))
  };

  const desktopCapturer = {
    getSources: vi.fn(async() => [{id: 'screen:0:0', name: 'Entire Screen'}])
  };

  const openExternal = vi.fn();
  const onShareFromView = vi.fn(async() => ({delivered: true}));

  const shell = createMultimodalShell({
    mainWindow,
    WebContentsView: MockWebContentsView,
    session,
    Menu,
    ipcMain,
    desktopCapturer,
    openExternal,
    isDev:           true,
    onShareFromView,
    ...options
  });

  return {
    childViews,
    createdViews,
    desktopCapturer,
    ipcHandlers,
    ipcListeners,
    mainWebContents,
    mainWindow,
    menuTemplates,
    onShareFromView,
    openExternal,
    partitionSessions,
    shell
  };
}

describe('Electron multi-modal shell', () => {
  it('strips Electron and Ugram tokens from the Chrome desktop User-Agent', () => {
    const clean = computeCleanUserAgent(
      'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Ugram/1.0.0 Chrome/136.0.0.0 Electron/42.5.0 Safari/537.36'
    );

    expect(clean).toBe(
      'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36'
    );
    expect(clean).not.toContain('Electron/');
    expect(clean.toLowerCase()).not.toContain('ugram/');
  });

  it('validates allowed service URLs and clamps bounds to non-negative integers', () => {
    expect(isAllowedServiceUrl('x', 'https://x.com/home')).toBe(true);
    expect(isAllowedServiceUrl('x', 'https://accounts.google.com/o/oauth2/auth')).toBe(true);
    expect(isAllowedServiceUrl('x', 'https://appleid.apple.com/auth/authorize')).toBe(true);
    expect(isAllowedServiceUrl('x', 'https://evil.example.com/phish')).toBe(false);
    expect(isAllowedServiceUrl('whatsapp', 'https://web.whatsapp.com/')).toBe(true);
    expect(isAllowedServiceUrl('whatsapp', 'https://whatsapp.com/download')).toBe(true);
    expect(isAllowedServiceUrl('whatsapp', 'https://example.org/')).toBe(false);
    expect(isAllowedServiceUrl('reddit', 'https://www.reddit.com/r/programming')).toBe(true);
    expect(isAllowedServiceUrl('reddit', 'https://old.reddit.com/r/javascript')).toBe(true);
    expect(isAllowedServiceUrl('reddit', 'https://sh.reddit.com/')).toBe(true);
    expect(isAllowedServiceUrl('reddit', 'https://redd.it/abc123')).toBe(true);
    expect(isAllowedServiceUrl('reddit', 'https://i.redd.it/image.png')).toBe(true);
    expect(isAllowedServiceUrl('reddit', 'https://v.redd.it/video')).toBe(true);
    expect(isAllowedServiceUrl('reddit', 'https://accounts.google.com/o/oauth2/auth')).toBe(true);
    expect(isAllowedServiceUrl('reddit', 'https://appleid.apple.com/auth/authorize')).toBe(true);
    expect(isAllowedServiceUrl('reddit', 'https://evil.example.com/phish')).toBe(false);

    expect(clampBounds({x: -10, y: 40.6, width: 1200.4, height: '800'})).toEqual({
      x:      0,
      y:      41,
      width:  1200,
      height: 800
    });
  });

  it('offers direct X sign-in for Google OAuth popups in the same view', async() => {
    const dialog = {showMessageBox: vi.fn().mockResolvedValue({response: 0})};
    const {createdViews, mainWindow, openExternal, shell} = createHarness({dialog});
    await shell.switchMode('x');
    const wc = createdViews[0].webContents;
    const [[open]] = wc.setWindowOpenHandler.mock.calls;
    expect(open({url: 'https://accounts.google.com/gsi/select'})).toEqual({action: 'deny'});
    expect(dialog.showMessageBox).toHaveBeenCalledWith(mainWindow, expect.objectContaining({cancelId: 1}));
    await dialog.showMessageBox.mock.results[0].value;
    expect(wc.loadURL).toHaveBeenLastCalledWith('https://x.com/i/flow/login');
    expect(openExternal).not.toHaveBeenCalled();
  });

  it('intercepts versioned Google sign-in on X only for top-level redirects', async() => {
    const dialog = {showMessageBox: vi.fn().mockResolvedValue({response: 1})};
    const {createdViews, shell} = createHarness({dialog});
    await shell.switchMode('x');
    const wc = createdViews[0].webContents;
    const url = 'https://accounts.google.com/v3/signin/rejected';
    const preventDefault = vi.fn();
    wc.emit('will-redirect', {url, preventDefault, isMainFrame: false});
    expect(preventDefault).not.toHaveBeenCalled();
    wc.emit('will-redirect', {url, preventDefault, isMainFrame: true});
    expect(preventDefault).toHaveBeenCalledOnce();
    expect(dialog.showMessageBox).toHaveBeenCalledOnce();
  });

  it('keeps X in place on cancellation and leaves other navigation alone', async() => {
    const dialog = {showMessageBox: vi.fn().mockResolvedValue({response: 1})};
    const {createdViews, shell} = createHarness({dialog});
    await shell.switchMode('x');
    const wc = createdViews[0].webContents;
    const event = {preventDefault: vi.fn()};
    const url = 'https://accounts.google.com/o/oauth2/v2/auth';
    wc.emit('will-navigate', event, url);
    expect(event.preventDefault).toHaveBeenCalledOnce();
    await dialog.showMessageBox.mock.results[0].value;
    expect(wc.getURL()).toBe('https://x.com/home');
    wc.emit('will-navigate', event, 'https://accounts.google.com/account');
    await shell.switchMode('reddit');
    createdViews[1].webContents.emit('will-navigate', event, url);
    expect(event.preventDefault).toHaveBeenCalledOnce();
    expect(dialog.showMessageBox).toHaveBeenCalledOnce();
  });

  it('lazily creates external views, preserves them across mode switches, and hides them when overlays open', async() => {
    const {childViews, createdViews, mainWindow, shell} = createHarness();

    expect(createdViews).toHaveLength(0);
    expect(shell.getState().activeMode).toBe('telegram');

    shell.setBounds({x: 0, y: 42, width: 1280, height: 818});

    await shell.switchMode('x');
    expect(createdViews).toHaveLength(1);
    expect(childViews).toHaveLength(1);
    expect(createdViews[0].bounds).toEqual({x: 0, y: 42, width: 1280, height: 818});
    expect(createdViews[0].visible).toBe(true);

    // Opening a renderer overlay detaches the WebContentsView without destroying it
    shell.setOverlayVisible(true);
    expect(childViews).toHaveLength(0);
    expect(createdViews[0].visible).toBe(false);
    expect(createdViews[0].webContents.isDestroyed()).toBe(false);

    // Closing overlay reattaches the same view with preserved bounds
    shell.setOverlayVisible(false);
    expect(childViews).toHaveLength(1);
    expect(createdViews[0].visible).toBe(true);
    expect(createdViews[0].bounds).toEqual({x: 0, y: 42, width: 1280, height: 818});

    // Switching to Telegram detaches X while keeping its WebContents alive
    await shell.switchMode('telegram');
    expect(childViews).toHaveLength(0);
    expect(createdViews[0].webContents.isDestroyed()).toBe(false);

    // Switching back to X reuses the existing instance instead of creating a second view
    await shell.switchMode('x');
    expect(createdViews).toHaveLength(1);
    expect(childViews).toHaveLength(1);
    expect(mainWindow.webContents.send).toHaveBeenCalledWith(MULTIMODAL_CHANNELS.stateChanged, expect.any(Object));
  });

  it('fully enables WebRTC permissions, screen capture, backgroundThrottling=false, and unmuted audio for WhatsApp Web', async() => {
    const {createdViews, desktopCapturer, partitionSessions, shell} = createHarness();

    await shell.switchMode('whatsapp');
    const waView = createdViews[0];
    const waSession = partitionSessions.get('persist:ugram-whatsapp');

    expect(waView.options.webPreferences).toMatchObject({
      partition:            'persist:ugram-whatsapp',
      contextIsolation:     true,
      sandbox:              true,
      nodeIntegration:      false,
      backgroundThrottling: false
    });
    expect(waView.webContents.setAudioMuted).toHaveBeenCalledWith(false);
    expect(waView.webContents.isAudioMuted()).toBe(false);

    expect(waSession.setUserAgent).toHaveBeenCalledWith(shell.cleanUserAgent);
    expect(waSession.setPermissionRequestHandler).toHaveBeenCalledOnce();
    expect(waSession.setPermissionCheckHandler).toHaveBeenCalledOnce();
    expect(waSession.setDisplayMediaRequestHandler).toHaveBeenCalledOnce();

    const requestHandler = waSession.setPermissionRequestHandler.mock.calls[0][0];
    const checkHandler = waSession.setPermissionCheckHandler.mock.calls[0][0];
    const displayMediaHandler = waSession.setDisplayMediaRequestHandler.mock.calls[0][0];

    const webrtcPermissions = [
      'media',
      'mediaKeySystem',
      'audioCapture',
      'videoCapture',
      'display-capture',
      'speaker-selection',
      'notifications',
      'clipboard-read',
      'clipboard-sanitized-write',
      'fullscreen',
      'pointerLock',
      'hid'
    ];

    for(const permission of webrtcPermissions) {
      const cb = vi.fn();
      requestHandler(waView.webContents, permission, cb, {requestingUrl: 'https://web.whatsapp.com/'});
      expect(cb).toHaveBeenCalledWith(true);
      expect(checkHandler(waView.webContents, permission, 'https://web.whatsapp.com')).toBe(true);
    }

    // Untrusted origin is rejected
    const untrustedCb = vi.fn();
    requestHandler(waView.webContents, 'media', untrustedCb, {requestingUrl: 'https://evil.example.com/'});
    expect(untrustedCb).toHaveBeenCalledWith(false);
    expect(checkHandler(waView.webContents, 'media', 'https://evil.example.com')).toBe(false);

    // Display media handler resolves desktopCapturer sources for WebRTC screen sharing
    const displayCb = vi.fn();
    await displayMediaHandler({securityOrigin: 'https://web.whatsapp.com', audioRequested: true}, displayCb);
    expect(desktopCapturer.getSources).toHaveBeenCalledWith({types: ['screen', 'window']});
    expect(displayCb).toHaveBeenCalledWith({
      video: {id: 'screen:0:0', name: 'Entire Screen'},
      audio: 'loopback'
    });

    // Switching away to Telegram keeps WhatsApp WebContents alive and unmuted so calls do not drop
    await shell.switchMode('telegram');
    expect(waView.webContents.isDestroyed()).toBe(false);
    expect(waView.webContents.isAudioMuted()).toBe(false);
  });

  it('builds native context menu bridge actions and forwards clicks to share handler', async() => {
    const {createdViews, menuTemplates, onShareFromView, shell} = createHarness();

    await shell.switchMode('x');
    const xWc = createdViews[0].webContents;
    xWc.emit('context-menu', {}, {
      selectionText: 'Breaking news',
      linkURL:       'https://x.com/user/status/123',
      srcURL:        'https://pbs.twimg.com/media/photo.jpg',
      pageURL:       'https://x.com/home',
      mediaType:     'image',
      isEditable:    false,
      x:             10,
      y:             20
    });

    const template = menuTemplates[0];
    const labels = template.map((item) => item.label).filter(Boolean);
    expect(labels).toContain('Share to Telegram');
    expect(labels).toContain('Share to WhatsApp');
    expect(labels).toContain('Share to Reddit');
    expect(labels).toContain('Save to Ugram Bridge');
    expect(labels).toContain('Inspect Element');

    const shareToTelegram = template.find((item) => item.label === 'Share to Telegram');
    shareToTelegram.click();

    expect(onShareFromView).toHaveBeenCalledWith(expect.objectContaining({
      source: 'x',
      target: 'telegram',
      text:   'Breaking news',
      url:    'https://x.com/user/status/123',
      srcURL: 'https://pbs.twimg.com/media/photo.jpg',
      kind:   'media'
    }));

    await shell.switchMode('reddit');
    const redditView = createdViews[1];
    expect(redditView.options.webPreferences.partition).toBe('persist:ugram-reddit');
    expect(redditView.webContents.loadURL).toHaveBeenCalledWith('https://www.reddit.com/', expect.any(Object));
    expect(shell.listViews().map((v) => v.mode)).toEqual(['telegram', 'x', 'whatsapp', 'reddit']);

    redditView.webContents.emit('context-menu', {}, {
      selectionText: 'Interesting thread',
      pageURL:       'https://www.reddit.com/r/programming/comments/abc/test/',
      isEditable:    false
    });
    const redditLabels = menuTemplates[1].map((item) => item.label).filter(Boolean);
    expect(redditLabels).toContain('Share to Telegram');
    expect(redditLabels).toContain('Share to X');
    expect(redditLabels).toContain('Share to WhatsApp');
    expect(redditLabels).not.toContain('Share to Reddit');
    expect(redditLabels).toContain('Save to Ugram Bridge');
  });

  it('caps console ring buffers at 200 entries per target and supports service badge, share delivery, and hot script injection', async() => {
    const {createdViews, ipcListeners, mainWebContents, shell} = createHarness();

    for(let i = 0; i < MAX_CONSOLE_ENTRIES + 25; ++i) {
      mainWebContents.emit('console-message', {level: 'info', message: `msg-${i}`, sourceId: 'app.js', lineNumber: i});
    }

    const logs = shell.getConsoleLogs('telegram');
    expect(logs.entries).toHaveLength(MAX_CONSOLE_ENTRIES);
    expect(logs.entries[0].message).toBe('msg-25');
    expect(logs.entries.at(-1).message).toBe(`msg-${MAX_CONSOLE_ENTRIES + 24}`);

    await shell.switchMode('whatsapp');
    const waWc = createdViews[0].webContents;

    // Unread badge update from servicePreload
    ipcListeners.get(SERVICE_INTERNAL_CHANNELS.badge)({sender: waWc}, {unreadCount: 7, title: '(7) WhatsApp'});
    expect(shell.getState().views.whatsapp.unreadCount).toBe(7);

    // Hot script injection
    await expect(shell.injectScript('whatsapp', '1 + 2')).resolves.toBe('eval:1 + 2');

    // Share delivery round-trip
    waWc.send.mockImplementationOnce((_channel, {requestId}) => {
      ipcListeners.get(SERVICE_INTERNAL_CHANNELS.receiveShareResult)(
        {sender: waWc},
        {requestId, result: {delivered: true, method: 'composer', reason: null}}
      );
    });

    const delivery = await shell.deliverShareToView('whatsapp', {text: 'hello'});
    expect(delivery).toEqual({delivered: true, method: 'composer', reason: null});

    shell.destroy();
    expect(waWc.close).toHaveBeenCalledOnce();
  });

  it('hot-reloads multimodal service configuration via refreshConfig() without restarting', async() => {
    const {createdViews, mainWindow, shell} = createHarness();

    try {
      const refreshed = shell.refreshConfig({
        MULTIMODAL_MODES:        ['telegram', 'x', 'whatsapp', 'reddit', 'bluesky'],
        SHARE_TARGETS:           ['telegram', 'x', 'whatsapp', 'reddit', 'bluesky', 'bridge'],
        EXTERNAL_SERVICE_CONFIG: {
          x: {
            mode:         'x',
            title:        'X',
            url:          'https://x.com/home',
            partition:    'persist:ugram-x',
            allowedHosts: ['x.com', 'twitter.com']
          },
          whatsapp: {
            mode:         'whatsapp',
            title:        'WhatsApp',
            url:          'https://web.whatsapp.com/',
            partition:    'persist:ugram-whatsapp',
            allowedHosts: ['web.whatsapp.com', 'whatsapp.com']
          },
          reddit: {
            mode:         'reddit',
            title:        'Reddit',
            url:          'https://www.reddit.com/',
            partition:    'persist:ugram-reddit',
            allowedHosts: ['reddit.com', 'www.reddit.com']
          },
          bluesky: {
            mode:         'bluesky',
            title:        'Bluesky',
            url:          'https://bsky.app/',
            partition:    'persist:ugram-bluesky',
            allowedHosts: ['bsky.app']
          }
        }
      });

      expect(refreshed.addedModes).toEqual(['bluesky']);
      expect(refreshed.modes).toContain('bluesky');
      expect(refreshed.shareTargets).toContain('bluesky');
      expect(VALID_SHARE_TARGETS.has('bluesky')).toBe(true);
      expect(isAllowedServiceUrl('bluesky', 'https://bsky.app/profile/test')).toBe(true);
      expect(isAllowedServiceUrl('bluesky', 'https://evil.example.com/')).toBe(false);
      expect(shell.getConsoleLogs('bluesky')).toEqual({target: 'bluesky', entries: []});
      expect(shell.listViews().map((v) => v.mode)).toContain('bluesky');
      expect(mainWindow.webContents.send).toHaveBeenCalledWith(
        MULTIMODAL_CHANNELS.stateChanged,
        expect.objectContaining({
          views: expect.objectContaining({
            bluesky: expect.objectContaining({mode: 'bluesky', title: 'Bluesky'})
          })
        })
      );

      await shell.switchMode('bluesky');
      expect(createdViews).toHaveLength(1);
      expect(createdViews[0].options.webPreferences.partition).toBe('persist:ugram-bluesky');
      expect(createdViews[0].webContents.loadURL).toHaveBeenCalledWith('https://bsky.app/', expect.any(Object));
    } finally {
      // Restore on-disk multimodalConstants for subsequent tests
      shell.refreshConfig();
      shell.destroy();
    }
  });

  it('supports multi-account add/switch/rename/remove, preserves default partitions, persists to JSON, aggregates unread, and grants WebRTC on secondary WhatsApp accounts', async() => {
    const dir = await mkdtemp(path.join(tmpdir(), 'ugram-accounts-'));
    const accountsStorePath = path.join(dir, 'ugram-multimodal-accounts.json');

    expect(getServicePartition('x', DEFAULT_ACCOUNT_ID)).toBe('persist:ugram-x');
    expect(getServicePartition('whatsapp', DEFAULT_ACCOUNT_ID)).toBe('persist:ugram-whatsapp');
    expect(getServicePartition('reddit', DEFAULT_ACCOUNT_ID)).toBe('persist:ugram-reddit');
    expect(getServicePartition('whatsapp', 'acc-2')).toBe('persist:ugram-whatsapp-acc-2');
    expect(makeViewKey('whatsapp', 'acc-2')).toBe('whatsapp:acc-2');

    const {childViews, createdViews, ipcListeners, partitionSessions, shell} = createHarness({accountsStorePath});

    await shell.switchMode('whatsapp');
    expect(createdViews).toHaveLength(1);
    const wa1View = createdViews[0];
    expect(wa1View.options.webPreferences.partition).toBe('persist:ugram-whatsapp');

    // Add second WhatsApp account
    const added = await shell.addAccount('whatsapp', {label: 'Work WA'});
    expect(added.account).toMatchObject({
      id:        'acc-2',
      label:     'Work WA',
      partition: 'persist:ugram-whatsapp-acc-2',
      active:    true,
      created:   true
    });
    expect(createdViews).toHaveLength(2);
    const wa2View = createdViews[1];
    expect(wa2View.options.webPreferences).toMatchObject({
      partition:            'persist:ugram-whatsapp-acc-2',
      contextIsolation:     true,
      sandbox:              true,
      nodeIntegration:      false,
      backgroundThrottling: false
    });
    expect(wa2View.webContents.setAudioMuted).toHaveBeenCalledWith(false);
    expect(childViews).toEqual([wa2View]);
    expect(wa1View.visible).toBe(false);
    expect(wa2View.visible).toBe(true);

    // Secondary WhatsApp account has full WebRTC permissions & display media handler
    const wa2Session = partitionSessions.get('persist:ugram-whatsapp-acc-2');
    expect(wa2Session).toBeTruthy();
    expect(wa2Session.setPermissionRequestHandler).toHaveBeenCalledOnce();
    expect(wa2Session.setPermissionCheckHandler).toHaveBeenCalledOnce();
    expect(wa2Session.setDisplayMediaRequestHandler).toHaveBeenCalledOnce();
    const wa2PermCb = vi.fn();
    wa2Session.setPermissionRequestHandler.mock.calls[0][0](wa2View.webContents, 'media', wa2PermCb, {requestingUrl: 'https://web.whatsapp.com/'});
    expect(wa2PermCb).toHaveBeenCalledWith(true);

    // Unread counts aggregate across both WhatsApp accounts
    const onBadge = ipcListeners.get(SERVICE_INTERNAL_CHANNELS.badge);
    onBadge({sender: wa1View.webContents}, {unreadCount: 3, title: '(3) WhatsApp'});
    onBadge({sender: wa2View.webContents}, {unreadCount: 4, title: '(4) WhatsApp'});

    const waSummary = shell.getState().views.whatsapp;
    expect(waSummary.activeAccountId).toBe('acc-2');
    expect(waSummary.unreadCount).toBe(7);
    expect(waSummary.accounts).toEqual([
      expect.objectContaining({id: 'default', label: 'Account 1', unreadCount: 3, active: false, partition: 'persist:ugram-whatsapp'}),
      expect.objectContaining({id: 'acc-2', label: 'Work WA', unreadCount: 4, active: true, partition: 'persist:ugram-whatsapp-acc-2'})
    ]);

    // Rename account + validation
    await shell.renameAccount('whatsapp', 'acc-2', 'Office WA');
    expect(shell.listAccounts('whatsapp').accounts[1].label).toBe('Office WA');
    await expect(shell.renameAccount('whatsapp', 'acc-2', '   ')).rejects.toThrow(/non-empty/);
    await expect(shell.renameAccount('whatsapp', 'acc-2', 'x'.repeat(41))).rejects.toThrow(/at most 40/);

    // Switch back to default account
    await shell.switchAccount('whatsapp', 'default');
    expect(childViews).toEqual([wa1View]);
    expect(shell.getState().views.whatsapp.activeAccountId).toBe('default');

    // Verify JSON persistence on disk
    const persisted = JSON.parse(await readFile(accountsStorePath, 'utf8'));
    expect(persisted.accounts.whatsapp).toEqual([
      {id: 'default', label: 'Account 1'},
      {id: 'acc-2', label: 'Office WA'}
    ]);
    expect(persisted.activeAccounts.whatsapp).toBe('default');

    // Reloading a new shell from the same accountsStorePath restores accounts
    const {shell: restoredShell} = createHarness({accountsStorePath});
    expect(restoredShell.listAccounts('whatsapp').accounts).toHaveLength(2);
    expect(restoredShell.listAccounts('whatsapp').accounts[1]).toMatchObject({
      id:        'acc-2',
      label:     'Office WA',
      partition: 'persist:ugram-whatsapp-acc-2'
    });
    restoredShell.destroy();

    // Reject removing default account; removing acc-2 closes its view and updates store
    await expect(shell.removeAccount('whatsapp', 'default')).rejects.toThrow(/Cannot remove the default account/);
    await shell.switchAccount('whatsapp', 'acc-2');
    const removed = await shell.removeAccount('whatsapp', 'acc-2');
    expect(removed.removedAccountId).toBe('acc-2');
    expect(wa2View.webContents.close).toHaveBeenCalledOnce();
    expect(shell.getState().views.whatsapp.activeAccountId).toBe('default');
    expect(shell.getState().views.whatsapp.accounts).toHaveLength(1);
    expect(shell.getState().views.whatsapp.unreadCount).toBe(3);

    shell.destroy();
  });

  it('isolates Telegram into a persistent WebContentsView using session.defaultSession, hides it on overlays, and routes shell vs telegram targets', async() => {
    const isAllowedTelegramNavigation = vi.fn((url) => url.startsWith('http://localhost:18180/'));
    const {
      childViews,
      createdViews,
      mainWebContents,
      openExternal,
      shell
    } = createHarness({
      telegramUrl: 'http://localhost:18180/',
      isAllowedTelegramNavigation
    });

    // Telegram WebContentsView is mounted immediately below the 38px shell bar using defaultSession
    expect(createdViews).toHaveLength(1);
    const tgView = createdViews[0];
    expect(tgView.options.webPreferences).toMatchObject({
      preload:              expect.stringMatching(/preload\.js$/),
      additionalArguments:  ['--ugram-embedded-telegram'],
      contextIsolation:     true,
      sandbox:              true,
      nodeIntegration:      false,
      backgroundThrottling: false
    });
    expect(tgView.options.webPreferences.partition).toBeUndefined();
    expect(tgView.options.webPreferences.session).toBeTruthy();
    expect(tgView.webContents.loadURL).toHaveBeenCalledWith('http://localhost:18180/');
    expect(tgView.visible).toBe(true);
    expect(tgView.bounds).toEqual({x: 0, y: 38, width: 1280, height: 822});
    expect(childViews).toEqual([tgView]);
    expect(shell.getState().isolatedShell).toBe(true);
    expect(shell.getWebContents('telegram')).toBe(tgView.webContents);
    expect(shell.getWebContents('shell')).toBe(mainWebContents);

    // Opening drawer/menu overlay on Telegram detaches Telegram view so shell chrome is never covered
    shell.setOverlayVisible(true);
    expect(childViews).toHaveLength(0);
    expect(tgView.visible).toBe(false);
    expect(tgView.webContents.isDestroyed()).toBe(false);

    // Closing overlay reattaches the same Telegram view with preserved bounds
    shell.setOverlayVisible(false);
    expect(childViews).toEqual([tgView]);
    expect(tgView.visible).toBe(true);
    expect(tgView.bounds).toEqual({x: 0, y: 38, width: 1280, height: 822});

    // Switching to X detaches Telegram without destroying it; switching back reuses it
    await shell.switchMode('x');
    expect(createdViews).toHaveLength(2);
    expect(childViews).toEqual([createdViews[1]]);
    expect(tgView.visible).toBe(false);
    expect(tgView.webContents.isDestroyed()).toBe(false);

    await shell.switchMode('telegram');
    expect(createdViews).toHaveLength(2);
    expect(childViews).toEqual([tgView]);
    expect(tgView.visible).toBe(true);

    // Console capture is separated between telegram view and shell host
    mainWebContents.emit('console-message', {level: 'info', message: 'shell-log', sourceId: 'shellHost.js', lineNumber: 1});
    tgView.webContents.emit('console-message', {level: 'info', message: 'tg-log', sourceId: 'index.js', lineNumber: 2});
    expect(shell.getConsoleLogs('shell').entries.map((e) => e.message)).toEqual(['shell-log']);
    expect(shell.getConsoleLogs('telegram').entries.map((e) => e.message)).toEqual(['tg-log']);

    // Disallowed external navigation inside Telegram opens externally
    const navEvent = {preventDefault: vi.fn()};
    tgView.webContents.emit('will-navigate', navEvent, 'https://example.com/external');
    expect(navEvent.preventDefault).toHaveBeenCalledOnce();
    expect(openExternal).toHaveBeenCalledWith('https://example.com/external');

    // Allowed same-origin account switch navigation is permitted
    const accountEvent = {preventDefault: vi.fn()};
    tgView.webContents.emit('will-navigate', accountEvent, 'http://localhost:18180/?account=2');
    expect(accountEvent.preventDefault).not.toHaveBeenCalled();

    shell.destroy();
    expect(tgView.webContents.close).toHaveBeenCalledOnce();
  });

  it('sanitizes localhost/Telegram titles, syncs mainWindow title with unread count, and enables frameless Ugram PiP on Telegram view', () => {
    const {
      createdViews,
      mainWindow,
      openExternal,
      shell
    } = createHarness({
      telegramUrl: 'http://localhost:18181/index.html'
    });

    const tgView = createdViews[0];
    const tgWc = tgView.webContents;

    // Localhost and legacy Telegram titles are sanitized to Ugram
    tgWc._setTitle('localhost:18181');
    tgWc.emit('page-title-updated', {}, 'localhost:18181');
    expect(shell.getState().views.telegram.title).toBe('Ugram');
    expect(mainWindow.setTitle).toHaveBeenLastCalledWith('Ugram');

    tgWc._setTitle('Telegram Web');
    tgWc.emit('page-title-updated', {}, 'Telegram Web');
    expect(shell.getState().views.telegram.title).toBe('Ugram');

    // Notification count updates telegram unreadCount and mainWindow title
    tgWc._setTitle('3 notifications — Ugram');
    tgWc.emit('page-title-updated', {}, '3 notifications — Ugram');
    expect(shell.getState().views.telegram.unreadCount).toBe(3);
    expect(mainWindow.setTitle).toHaveBeenLastCalledWith('(3) Ugram');

    // Clearing notifications resets mainWindow title back to Ugram
    tgWc._setTitle('Ugram');
    tgWc.emit('page-title-updated', {}, 'Ugram');
    expect(shell.getState().views.telegram.unreadCount).toBe(0);
    expect(mainWindow.setTitle).toHaveBeenLastCalledWith('Ugram');

    // Telegram WebContentsView allows about:blank Ugram PiP windows and denies external popups
    const [[windowOpenHandler]] = tgWc.setWindowOpenHandler.mock.calls;
    const pipRes = windowOpenHandler({
      url:       'about:blank',
      frameName: 'ugram-video-pip',
      features:  'width=480,height=270'
    });
    expect(pipRes.action).toBe('allow');
    expect(pipRes.overrideBrowserWindowOptions).toMatchObject({
      frame:       false,
      alwaysOnTop: true,
      title:       'Ugram'
    });

    const extRes = windowOpenHandler({url: 'https://example.com', frameName: '_blank'});
    expect(extRes).toEqual({action: 'deny'});
    expect(openExternal).toHaveBeenCalledWith('https://example.com');

    shell.destroy();
  });

  it('keeps active Telegram and external views mounted and interactive using drawer right-inset when Bridge drawer opens', async() => {
    const {childViews, createdViews, shell} = createHarness({
      telegramUrl: 'http://localhost:18180/'
    });

    const tgView = createdViews[0];
    expect(childViews).toEqual([tgView]);
    expect(tgView.visible).toBe(true);
    expect(tgView.bounds).toEqual({x: 0, y: 38, width: 1280, height: 822});

    // Opening Bridge drawer via rightInset resizes Telegram instead of unmounting/hiding it
    shell.setOverlayVisible({open: false, rightInset: 400});
    expect(shell.getState().overlayVisible).toBe(false);
    expect(shell.getState().drawerRightInset).toBe(400);
    expect(childViews).toEqual([tgView]);
    expect(tgView.visible).toBe(true);
    expect(tgView.bounds).toEqual({x: 0, y: 38, width: 880, height: 822});

    // Switching to Reddit while drawer is open mounts Reddit with the same right-inset
    await shell.switchMode('reddit');
    const redditView = createdViews[1];
    expect(childViews).toEqual([redditView]);
    expect(redditView.visible).toBe(true);
    expect(redditView.bounds).toEqual({x: 0, y: 38, width: 880, height: 822});

    // Updating inset via setDrawerInset clamps narrow viewports to at least 320px
    shell.setBounds({x: 0, y: 38, width: 600, height: 700});
    shell.setDrawerInset(400);
    expect(redditView.bounds).toEqual({x: 0, y: 38, width: 320, height: 700});

    // Closing drawer restores full bounds without remounting
    shell.setBounds({x: 0, y: 38, width: 1280, height: 822});
    shell.setOverlayVisible({open: false, rightInset: 0});
    expect(shell.getState().drawerRightInset).toBe(0);
    expect(childViews).toEqual([redditView]);
    expect(redditView.visible).toBe(true);
    expect(redditView.bounds).toEqual({x: 0, y: 38, width: 1280, height: 822});

    shell.destroy();
  });

  it('grants notifications unconditionally across defaultSession and all service sessions regardless of origin', async() => {
    const defaultSes = {
      setPermissionRequestHandler:   vi.fn(),
      setPermissionCheckHandler:     vi.fn(),
      setDisplayMediaRequestHandler: vi.fn()
    };
    const isAllowedOrigin = (url) => url.startsWith('ugram://app');
    configureDefaultSession(defaultSes, {isAllowedOrigin});

    const defaultReq = defaultSes.setPermissionRequestHandler.mock.calls[0][0];
    const defaultCheck = defaultSes.setPermissionCheckHandler.mock.calls[0][0];

    // Notifications are always granted on defaultSession even for external/arbitrary origins
    const notifCb = vi.fn();
    defaultReq({}, 'notifications', notifCb, {requestingUrl: 'https://external.example.org/alerts'});
    expect(notifCb).toHaveBeenCalledWith(true);
    expect(defaultCheck({}, 'notifications', 'https://external.example.org')).toBe(true);

    // Media/clipboard/fullscreen are granted for our app origin and denied for untrusted origins
    const appMediaCb = vi.fn();
    defaultReq({}, 'media', appMediaCb, {requestingUrl: 'ugram://app/index.html'});
    expect(appMediaCb).toHaveBeenCalledWith(true);
    expect(defaultCheck({}, 'fullscreen', 'ugram://app')).toBe(true);

    const evilMediaCb = vi.fn();
    defaultReq({}, 'media', evilMediaCb, {requestingUrl: 'https://evil.example.com/'});
    expect(evilMediaCb).toHaveBeenCalledWith(false);
    expect(defaultCheck({}, 'media', 'https://evil.example.com')).toBe(false);

    // Service sessions also unconditionally allow notifications for any origin
    const {createdViews, partitionSessions, shell} = createHarness();
    await shell.switchMode('x');
    const xView = createdViews[0];
    const xSes = partitionSessions.get('persist:ugram-x');
    const xReq = xSes.setPermissionRequestHandler.mock.calls[0][0];
    const xCheck = xSes.setPermissionCheckHandler.mock.calls[0][0];

    const xNotifCb = vi.fn();
    xReq(xView.webContents, 'notifications', xNotifCb, {requestingUrl: 'https://arbitrary-cdn.example.net/'});
    expect(xNotifCb).toHaveBeenCalledWith(true);
    expect(xCheck(xView.webContents, 'notifications', 'https://arbitrary-cdn.example.net')).toBe(true);

    shell.destroy();
  });

  it('focusWorkspace restores/shows/focuses mainWindow, switches workspace & account, and relays service notification clicks', async() => {
    const {
      childViews,
      createdViews,
      ipcHandlers,
      ipcListeners,
      mainWindow,
      shell
    } = createHarness({
      telegramUrl: 'http://localhost:18180/'
    });

    const tgView = createdViews[0];
    await shell.switchMode('x');
    const xView = createdViews[1];

    // dom-ready injects main-world Notification click hook into service view
    xView.webContents.emit('dom-ready');
    expect(xView.webContents.executeJavaScript).toHaveBeenCalledWith(SERVICE_NOTIFICATION_HOOK_SCRIPT, true);

    // Simulate window minimized and hidden in tray while overlay was open on X
    mainWindow.isMinimized.mockReturnValue(true);
    mainWindow.isVisible.mockReturnValue(false);
    shell.setOverlayVisible(true);

    // Clicking a Telegram notification invokes focusWorkspace('telegram')
    const focusHandler = ipcHandlers.get(MULTIMODAL_CHANNELS.focusWorkspace);
    const state = await focusHandler({}, {mode: 'telegram'});

    expect(mainWindow.restore).toHaveBeenCalledOnce();
    expect(mainWindow.show).toHaveBeenCalledOnce();
    expect(mainWindow.focus).toHaveBeenCalledOnce();
    expect(state.activeMode).toBe('telegram');
    expect(state.overlayVisible).toBe(false);
    expect(childViews).toEqual([tgView]);
    expect(tgView.webContents.focus).toHaveBeenCalledOnce();

    // Add a second WhatsApp account, switch back to Telegram, then simulate a notification click from wa2
    await shell.switchMode('whatsapp');
    await shell.addAccount('whatsapp', {label: 'Work WA'});
    const wa2View = createdViews[3];
    await shell.switchMode('telegram');
    expect(shell.getState().activeMode).toBe('telegram');

    mainWindow.focus.mockClear();
    const onNotifClick = ipcListeners.get(SERVICE_INTERNAL_CHANNELS.notificationClick);
    onNotifClick({sender: wa2View.webContents});
    await Promise.resolve();

    expect(mainWindow.focus).toHaveBeenCalledOnce();
    expect(shell.getState().activeMode).toBe('whatsapp');
    expect(shell.getState().views.whatsapp.activeAccountId).toBe('acc-2');
    expect(childViews).toEqual([wa2View]);
    expect(wa2View.webContents.focus).toHaveBeenCalledOnce();

    shell.destroy();
  });

  it('routes cross-workspace links (x.com/fxtwitter, wa.me, reddit/redd.it, t.me/tg) to logged-in workspaces and falls back to openExternal otherwise', async() => {
    const {resolveCrossWorkspaceLink} = require('./serviceNavigation');
    expect(resolveCrossWorkspaceLink('https://fxtwitter.com/user/status/123')).toEqual({
      mode:          'x',
      url:           'https://x.com/user/status/123',
      requiresLogin: true
    });
    expect(resolveCrossWorkspaceLink('https://wa.me/5511999999999?text=hi')).toEqual({
      mode:          'whatsapp',
      url:           'https://web.whatsapp.com/send?phone=5511999999999&text=hi',
      requiresLogin: true
    });
    expect(resolveCrossWorkspaceLink('https://redd.it/abc123')).toEqual({
      mode:          'reddit',
      url:           'https://www.reddit.com/comments/abc123/',
      requiresLogin: true
    });
    expect(resolveCrossWorkspaceLink('https://t.me/brauliobo/42')).toEqual({
      mode:          'telegram',
      url:           'https://t.me/brauliobo/42',
      requiresLogin: false
    });
    expect(resolveCrossWorkspaceLink('https://example.org/page')).toBeNull();

    const {createdViews, partitionSessions, shell} = createHarness({
      telegramUrl: 'http://localhost:18180/'
    });

    // When X has no auth cookies, routeCrossLink returns false (caller falls back to OS browser)
    const xSes = partitionSessions.get('persist:ugram-x') || {
      setUserAgent:                vi.fn(),
      setPermissionRequestHandler: vi.fn(),
      setPermissionCheckHandler:   vi.fn(),
      cookies:                     {get: vi.fn().mockResolvedValue([])}
    };
    partitionSessions.set('persist:ugram-x', xSes);
    expect(await shell.routeCrossLink('https://x.com/alice/status/1')).toBe(false);

    // When X has an auth_token cookie, routeCrossLink switches to X and loads the tweet URL
    xSes.cookies = {get: vi.fn().mockResolvedValue([{name: 'auth_token', value: 'tok'}])};
    expect(await shell.routeCrossLink('https://twitter.com/alice/status/2')).toBe(true);
    expect(shell.getState().activeMode).toBe('x');
    const xView = createdViews[1];
    expect(xView.webContents.loadURL).toHaveBeenCalledWith('https://x.com/alice/status/2');

    // t.me link from X switches back to Telegram and invokes appImManager.openUrl
    const tgView = createdViews[0];
    tgView.webContents.executeJavaScript.mockResolvedValueOnce(true);
    expect(await shell.routeCrossLink('https://t.me/ugram_channel/99')).toBe(true);
    expect(shell.getState().activeMode).toBe('telegram');
    expect(tgView.webContents.executeJavaScript).toHaveBeenCalledWith(
      expect.stringContaining('https://t.me/ugram_channel/99'),
      true
    );

    shell.destroy();
  });

  it('intercepts Ctrl+1..4 before-input-event inside X/Telegram WebContentsViews to switch workspaces reliably', async() => {
    const {createdViews, mainWebContents, shell} = createHarness({
      telegramUrl: 'http://localhost:18180/'
    });

    await shell.switchMode('x');
    expect(shell.getState().activeMode).toBe('x');

    const tgWc = createdViews[0].webContents;
    const xWc = createdViews[1].webContents;

    // Pressing Ctrl+1 while focused inside X switches back to Telegram and prevents default
    const preventDefault1 = vi.fn();
    xWc.emit('before-input-event', {preventDefault: preventDefault1}, {
      type:    'keyDown',
      control: true,
      meta:    false,
      alt:     false,
      shift:   false,
      code:    'Digit1',
      key:     '1'
    });
    expect(preventDefault1).toHaveBeenCalledOnce();
    expect(shell.getState().activeMode).toBe('telegram');

    // Pressing Ctrl+2 while focused inside Telegram switches to X
    const preventDefault2 = vi.fn();
    tgWc.emit('before-input-event', {preventDefault: preventDefault2}, {
      type:    'keyDown',
      control: true,
      meta:    false,
      alt:     false,
      shift:   false,
      code:    'Digit2',
      key:     '2'
    });
    expect(preventDefault2).toHaveBeenCalledOnce();
    expect(shell.getState().activeMode).toBe('x');

    // Ctrl+Shift+1 is ignored so other shortcuts aren't hijacked
    const preventDefaultIgnored = vi.fn();
    mainWebContents.emit('before-input-event', {preventDefault: preventDefaultIgnored}, {
      type:    'keyDown',
      control: true,
      meta:    false,
      alt:     false,
      shift:   true,
      code:    'Digit1',
      key:     '1'
    });
    expect(preventDefaultIgnored).not.toHaveBeenCalled();
    expect(shell.getState().activeMode).toBe('x');

    // Chrome navigation & zoom shortcuts while focused inside X
    xWc.navigationHistory = {
      canGoBack:    vi.fn(() => true),
      canGoForward: vi.fn(() => true),
      goBack:       vi.fn(),
      goForward:    vi.fn()
    };
    let xZoom = 0;
    xWc.getZoomLevel = vi.fn(() => xZoom);
    xWc.setZoomLevel = vi.fn((level) => {
      xZoom = level;
    });

    const backPrev = vi.fn();
    xWc.emit('before-input-event', {preventDefault: backPrev}, {
      type: 'keyDown', alt: true, control: false, meta: false, shift: false, key: 'ArrowLeft', code: 'ArrowLeft'
    });
    expect(backPrev).toHaveBeenCalledOnce();
    expect(xWc.navigationHistory.goBack).toHaveBeenCalledOnce();

    const fwdPrev = vi.fn();
    xWc.emit('before-input-event', {preventDefault: fwdPrev}, {
      type: 'keyDown', alt: true, control: false, meta: false, shift: false, key: 'ArrowRight', code: 'ArrowRight'
    });
    expect(fwdPrev).toHaveBeenCalledOnce();
    expect(xWc.navigationHistory.goForward).toHaveBeenCalledOnce();

    const reloadPrev = vi.fn();
    xWc.emit('before-input-event', {preventDefault: reloadPrev}, {
      type: 'keyDown', alt: false, control: true, meta: false, shift: false, key: 'r', code: 'KeyR'
    });
    expect(reloadPrev).toHaveBeenCalledOnce();
    expect(xWc.reload).toHaveBeenCalledOnce();

    const zoomInPrev = vi.fn();
    xWc.emit('before-input-event', {preventDefault: zoomInPrev}, {
      type: 'keyDown', alt: false, control: true, meta: false, shift: false, key: '=', code: 'Equal'
    });
    expect(zoomInPrev).toHaveBeenCalledOnce();
    expect(xZoom).toBe(0.5);

    const zoomResetPrev = vi.fn();
    xWc.emit('before-input-event', {preventDefault: zoomResetPrev}, {
      type: 'keyDown', alt: false, control: true, meta: false, shift: false, key: '0', code: 'Digit0'
    });
    expect(zoomResetPrev).toHaveBeenCalledOnce();
    expect(xZoom).toBe(0);

    const homePrev = vi.fn();
    xWc.emit('before-input-event', {preventDefault: homePrev}, {
      type: 'keyDown', alt: true, control: false, meta: false, shift: false, key: 'Home', code: 'Home'
    });
    expect(homePrev).toHaveBeenCalledOnce();
    expect(xWc.loadURL).toHaveBeenCalledWith('https://x.com/home');

    shell.destroy();
  });

  it('floats the account switcher popover over the active workspace without hiding or unmounting it', async() => {
    const {childViews, createdViews, mainWebContents, shell} = createHarness({
      telegramUrl: 'http://localhost:18181/index.html',
      shellUrl:    'http://localhost:18181/shell.html'
    });

    const tgView = createdViews[0];
    expect(childViews).toEqual([tgView]);
    expect(tgView.visible).toBe(true);

    // Opening the account popover keeps Telegram mounted and visible underneath,
    // mounts the transparent popover WebContentsView on top, and loads ?popover=accounts
    const openedState = shell.setAccountPopover({open: true, x: 248, y: 38, width: 304, height: 196});
    expect(openedState.accountPopoverOpen).toBe(true);
    expect(openedState.overlayVisible).toBe(false);
    expect(createdViews).toHaveLength(2);
    const popoverView = createdViews[1];
    expect(popoverView.setBackgroundColor).toHaveBeenCalledWith('#00000000');
    expect(popoverView.webContents.loadURL).toHaveBeenCalledWith('http://localhost:18181/shell.html?popover=accounts');
    expect(childViews).toEqual([tgView, popoverView]);
    expect(tgView.visible).toBe(true);
    expect(popoverView.visible).toBe(true);
    expect(popoverView.bounds).toEqual({x: 248, y: 38, width: 304, height: 196});
    expect(popoverView.webContents.focus).toHaveBeenCalledOnce();

    // Resizing the popover updates height while preserving x/y and keeping Telegram mounted
    shell.setAccountPopover({open: true, width: 304, height: 240});
    expect(popoverView.bounds).toEqual({x: 248, y: 38, width: 304, height: 240});
    expect(tgView.visible).toBe(true);

    // Blurring popover when mainWindow.webContents (ShellBar) is focused does NOT prematurely close it
    mainWebContents.isFocused = vi.fn(() => true);
    popoverView.webContents.emit('blur');
    expect(shell.getState().accountPopoverOpen).toBe(true);

    // Focusing the Telegram workspace view closes the popover without affecting Telegram
    tgView.webContents.emit('focus');
    expect(shell.getState().accountPopoverOpen).toBe(false);
    expect(childViews).toEqual([tgView]);
    expect(popoverView.visible).toBe(false);
    expect(tgView.visible).toBe(true);

    // Reopening reuses the same popover WebContentsView without creating a new one
    shell.setAccountPopover({open: true, x: 260, y: 38, width: 304, height: 180});
    expect(createdViews).toHaveLength(2);
    expect(childViews).toEqual([tgView, popoverView]);

    // Switching mode auto-closes the popover cleanly
    await shell.switchMode('x');
    expect(shell.getState().accountPopoverOpen).toBe(false);
    expect(popoverView.visible).toBe(false);

    shell.destroy();
  });

  it('switches Telegram accounts with zero-reload warm WebContentsViews, updates getWebContents, and supports dispose', async() => {
    const {
      childViews,
      createdViews,
      ipcHandlers,
      mainWebContents,
      shell
    } = createHarness({
      telegramUrl: 'http://localhost:18181/index.html',
      shellUrl:    'http://localhost:18181/shell.html'
    });

    // Account 1 is created & mounted at index.html
    expect(createdViews).toHaveLength(1);
    const tg1View = createdViews[0];
    expect(tg1View.webContents.loadURL).toHaveBeenCalledTimes(1);
    expect(tg1View.webContents.loadURL).toHaveBeenCalledWith('http://localhost:18181/index.html');
    expect(childViews).toEqual([tg1View]);
    expect(tg1View.visible).toBe(true);
    expect(shell.getWebContents('telegram')).toBe(tg1View.webContents);
    expect(shell.getState().views.telegram.activeAccountId).toBe('1');
    expect(shell.getState().views.telegram.activeAccountNumber).toBe(1);

    // Switch 1 -> 2 lazily creates Account 2 at ?account=2 using the SAME defaultSession
    const switch2State = await shell.switchTelegramAccount(2);
    expect(createdViews).toHaveLength(2);
    const tg2View = createdViews[1];
    expect(tg2View.options.webPreferences.session).toBe(tg1View.options.webPreferences.session);
    expect(tg2View.webContents.loadURL).toHaveBeenCalledTimes(1);
    expect(tg2View.webContents.loadURL).toHaveBeenCalledWith('http://localhost:18181/index.html?account=2');
    expect(tg1View.visible).toBe(false);
    expect(tg2View.visible).toBe(true);
    expect(tg1View.webContents.setBackgroundThrottling).toHaveBeenLastCalledWith(true);
    expect(tg2View.webContents.setBackgroundThrottling).toHaveBeenLastCalledWith(false);
    expect(childViews).toEqual([tg2View]);
    expect(tg2View.webContents.focus).toHaveBeenCalledOnce();
    expect(switch2State.activeAccountId).toBe('2');
    expect(switch2State.views.telegram.activeAccountId).toBe('2');
    expect(shell.getWebContents('telegram')).toBe(tg2View.webContents);
    expect(shell.getWebContents('telegram', {accountId: '1'})).toBe(tg1View.webContents);
    expect(shell.getWebContents('telegram', {accountNumber: 1})).toBe(tg1View.webContents);

    // Unread counts aggregate across warm Telegram views
    tg1View.webContents.emit('page-title-updated', {}, '(2) Telegram');
    tg2View.webContents.emit('page-title-updated', {}, '(5) Telegram');
    expect(shell.getState().views.telegram.unreadCount).toBe(7);

    // Switch 2 -> 1 reuses warm Account 1 WITHOUT calling loadURL or reload again!
    tg1View.webContents.focus.mockClear();
    const switch1State = await shell.switchTelegramAccount(1);
    expect(createdViews).toHaveLength(2);
    expect(tg1View.webContents.loadURL).toHaveBeenCalledTimes(1);
    expect(tg1View.webContents.reload).not.toHaveBeenCalled();
    expect(tg2View.webContents.reload).not.toHaveBeenCalled();
    expect(tg1View.visible).toBe(true);
    expect(tg2View.visible).toBe(false);
    expect(tg1View.webContents.setBackgroundThrottling).toHaveBeenLastCalledWith(false);
    expect(tg2View.webContents.setBackgroundThrottling).toHaveBeenLastCalledWith(true);
    expect(childViews).toEqual([tg1View]);
    expect(tg1View.webContents.focus).toHaveBeenCalledOnce();
    expect(switch1State.views.telegram.activeAccountId).toBe('1');
    expect(shell.getWebContents('telegram')).toBe(tg1View.webContents);

    // switchAccount('telegram', 'tg-2' | '2' | 2) and IPC channel all route cleanly to warm views
    await shell.switchMode('x');
    expect(shell.getState().activeMode).toBe('x');

    const switchedViaGeneric = await shell.switchAccount('telegram', 'tg-2');
    expect(switchedViaGeneric.activeMode).toBe('telegram');
    expect(switchedViaGeneric.views.telegram.activeAccountId).toBe('2');
    expect(childViews).toEqual([tg2View]);
    expect(tg2View.webContents.loadURL).toHaveBeenCalledTimes(1);

    const ipcHandler = ipcHandlers.get(MULTIMODAL_CHANNELS.switchTelegramAccount);
    expect(typeof ipcHandler).toBe('function');
    const ipcState = await ipcHandler({}, {accountNumber: 1});
    expect(ipcState.views.telegram.activeAccountId).toBe('1');
    expect(childViews).toEqual([tg1View]);
    expect(mainWebContents.send).toHaveBeenCalledWith(
      MULTIMODAL_CHANNELS.stateChanged,
      expect.objectContaining({
        activeMode: 'telegram',
        views:      expect.objectContaining({
          telegram: expect.objectContaining({activeAccountId: '1', activeAccountNumber: 1})
        })
      })
    );
    // Both warm Telegram views receive stateChanged notifications
    expect(tg1View.webContents.send).toHaveBeenCalledWith(MULTIMODAL_CHANNELS.stateChanged, expect.any(Object));
    expect(tg2View.webContents.send).toHaveBeenCalledWith(MULTIMODAL_CHANNELS.stateChanged, expect.any(Object));

    // Invalid account numbers reject cleanly
    await expect(shell.switchTelegramAccount(0)).rejects.toThrow(/Invalid Telegram account number/);
    await expect(shell.switchTelegramAccount(5)).rejects.toThrow(/Invalid Telegram account number/);
    await expect(shell.switchAccount('telegram', 'acc-9')).rejects.toThrow(/Invalid Telegram account number/);

    // Disposing Account 2 closes its view cleanly while preserving Account 1
    const disposed = shell.disposeTelegramAccountView(2);
    expect(disposed).toEqual({disposed: true, accountNumber: 2, activeAccountNumber: 1});
    expect(tg2View.webContents.close).toHaveBeenCalledOnce();
    expect(shell.getWebContents('telegram', {createIfMissing: false, accountNumber: 2})).toBeNull();
    expect(shell.getWebContents('telegram')).toBe(tg1View.webContents);

    shell.destroy();
  });

  it('pre-warms all signed-in Telegram accounts without stealing active slot or focus and keeps them alive across switches', async() => {
    const {
      childViews,
      createdViews,
      ipcHandlers,
      shell
    } = createHarness({
      telegramUrl: 'http://localhost:18181/index.html',
      autoWarmExternalAccounts: false
    });

    expect(createdViews).toHaveLength(1);
    const tg1View = createdViews[0];
    expect(shell.getState().views.telegram.activeAccountNumber).toBe(1);

    // Pre-warm accounts 1..4 via IPC with duplicates & invalid entries ignored
    const warmHandler = ipcHandlers.get(MULTIMODAL_CHANNELS.warmTelegramAccounts);
    expect(typeof warmHandler).toBe('function');
    const warmState = await warmHandler({}, [1, 2, 3, 2, 'tg-4', 99, 0]);

    expect(warmState.warmedAccounts).toEqual([1, 2, 3, 4]);
    expect(warmState.activeMode).toBe('telegram');
    expect(warmState.views.telegram.activeAccountNumber).toBe(1);
    expect(createdViews).toHaveLength(4);

    // Only Account 1 stays mounted and visible; background slots stay alive with backgroundThrottling=false and audioMuted=false
    expect(childViews).toEqual([tg1View]);
    for(let i = 1; i < 4; ++i) {
      const bgView = createdViews[i];
      expect(bgView.visible).toBe(false);
      expect(bgView.options.webPreferences.backgroundThrottling).toBe(false);
      expect(bgView.webContents.isAudioMuted()).toBe(false);
      expect(bgView.webContents.focus).not.toHaveBeenCalled();
    }
    expect(createdViews[1].webContents.loadURL).toHaveBeenCalledWith('http://localhost:18181/index.html?account=2');
    expect(createdViews[2].webContents.loadURL).toHaveBeenCalledWith('http://localhost:18181/index.html?account=3');
    expect(createdViews[3].webContents.loadURL).toHaveBeenCalledWith('http://localhost:18181/index.html?account=4');

    // Switching to Account 3 is instantaneous (zero extra view creation or reload) and keeps all views alive
    await shell.switchTelegramAccount(3);
    expect(createdViews).toHaveLength(4);
    expect(childViews).toEqual([createdViews[2]]);
    expect(createdViews[2].webContents.loadURL).toHaveBeenCalledTimes(1);
    expect(createdViews[2].webContents.reload).not.toHaveBeenCalled();
    for(const view of createdViews) {
      expect(view.webContents.isDestroyed()).toBe(false);
    }

    shell.destroy();
  });

  it('pre-warms all logged-in external service accounts (including multi-account) without stealing focus and keeps views alive', async() => {
    const dir = await mkdtemp(path.join(tmpdir(), 'ugram-warm-external-'));
    const accountsStorePath = path.join(dir, 'ugram-multimodal-accounts.json');

    // Seed two WhatsApp accounts and two X accounts on disk
    const {shell: seedShell} = createHarness({
      accountsStorePath,
      autoWarmExternalAccounts: false
    });
    await seedShell.addAccount('whatsapp', {label: 'Work WA'});
    await seedShell.addAccount('x', {label: 'Alt X'});
    seedShell.destroy();

    const {
      childViews,
      createdViews,
      partitionSessions,
      shell
    } = createHarness({
      telegramUrl: 'http://localhost:18181/index.html',
      accountsStorePath,
      autoWarmExternalAccounts: false
    });

    const tg1View = createdViews[0];

    // Configure logged-in cookies for: X default, X acc-2, WhatsApp default, WhatsApp acc-2; Reddit stays logged out
    const mockCookiesByPartition = {
      'persist:ugram-x':              [{name: 'auth_token', value: 'tok-1'}],
      'persist:ugram-x-acc-2':        [{name: 'twid', value: 'u=2'}],
      'persist:ugram-whatsapp':       [{name: 'wa_ul', value: '1'}],
      'persist:ugram-whatsapp-acc-2': [{name: 'wa_ul', value: '2'}],
      'persist:ugram-reddit':         []
    };
    const makeCookieSession = (partition) => ({
      partition,
      setUserAgent:                  vi.fn(),
      setPermissionRequestHandler:   vi.fn(),
      setPermissionCheckHandler:     vi.fn(),
      setDisplayMediaRequestHandler: vi.fn(),
      cookies:                       {
        get: vi.fn(async() => mockCookiesByPartition[partition] || [])
      }
    });
    for(const partition of Object.keys(mockCookiesByPartition)) {
      partitionSessions.set(partition, makeCookieSession(partition));
    }

    const result = await shell.warmAllExternalAccounts();
    expect(result.warmed).toEqual([
      {mode: 'x', accountId: 'default'},
      {mode: 'x', accountId: 'acc-2'},
      {mode: 'whatsapp', accountId: 'default'},
      {mode: 'whatsapp', accountId: 'acc-2'}
    ]);

    // Active mode & mounted view remain Telegram Account 1; logged-out Reddit was not created
    expect(shell.getState().activeMode).toBe('telegram');
    expect(childViews).toEqual([tg1View]);
    expect(createdViews).toHaveLength(5); // tg1 + x default + x acc-2 + wa default + wa acc-2
    expect(shell.getState().views.reddit.created).toBe(false);

    // Every warmed external view stays alive in background with backgroundThrottling=false and audioMuted=false
    for(let i = 1; i < createdViews.length; ++i) {
      expect(createdViews[i].visible).toBe(false);
      expect(createdViews[i].options.webPreferences.backgroundThrottling).toBe(false);
      expect(createdViews[i].webContents.isAudioMuted()).toBe(false);
      expect(createdViews[i].webContents.focus).not.toHaveBeenCalled();
    }

    // Switching to warmed WhatsApp acc-2 reuses the view with zero extra creation or reload
    await shell.switchAccount('whatsapp', 'acc-2', {switchMode: true});
    expect(createdViews).toHaveLength(5);
    expect(shell.getState().activeMode).toBe('whatsapp');
    expect(shell.getState().views.whatsapp.activeAccountId).toBe('acc-2');
    for(const view of createdViews) {
      expect(view.webContents.isDestroyed()).toBe(false);
    }

    // Switching back to Telegram keeps WhatsApp views alive
    await shell.switchMode('telegram');
    expect(childViews).toEqual([tg1View]);
    for(const view of createdViews) {
      expect(view.webContents.isDestroyed()).toBe(false);
    }

    shell.destroy();
  });

  it('force-injects background animation pause stylesheet on dom-ready and did-finish-load for hidden external views', async() => {
    const {shell, createdViews} = createHarness({
      telegramUrl: 'http://localhost:18181/index.html',
      shellUrl:    'http://localhost:18181/shell.html'
    });

    // Ensure hidden X and WhatsApp views while Telegram remains active
    const xView = shell.ensureView('x');
    const waView = shell.ensureView('whatsapp');
    expect(createdViews.length).toBeGreaterThanOrEqual(3);

    // Clear initial about:blank executeJavaScript calls made before page load
    xView.webContents.executeJavaScript.mockClear();
    waView.webContents.executeJavaScript.mockClear();

    // When real pages fire dom-ready / did-finish-load while still hidden, pause CSS must be injected
    xView.webContents.emit('dom-ready');
    waView.webContents.emit('did-finish-load');

    const xScripts = xView.webContents.executeJavaScript.mock.calls.map(([script]) => String(script));
    const waScripts = waView.webContents.executeJavaScript.mock.calls.map(([script]) => String(script));
    expect(xScripts.some((s) => s.includes('ugram-bg-pause') && s.includes('animation-play-state:paused'))).toBe(true);
    expect(waScripts.some((s) => s.includes('ugram-bg-pause') && s.includes('animation-play-state:paused'))).toBe(true);

    // Switching to WhatsApp removes the pause stylesheet
    waView.webContents.executeJavaScript.mockClear();
    await shell.switchMode('whatsapp');
    const resumeScripts = waView.webContents.executeJavaScript.mock.calls.map(([script]) => String(script));
    expect(resumeScripts.some((s) => s.includes("getElementById('ugram-bg-pause')?.remove()"))).toBe(true);

    shell.destroy();
  });
});
