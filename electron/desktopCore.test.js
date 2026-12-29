// @vitest-environment node

import {EventEmitter} from 'node:events';
import {mkdtemp, readFile, stat, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {describe, expect, it, vi} from 'vitest';

const {
  createAutostartManager,
  getLinuxAutostartPath,
  LINUX_AUTOSTART_FILENAME
} = require('./autostart');
const {
  createDeepLinkManager,
  extractDeepLinkFromArgv,
  normalizeDeepLinkUrl,
  registerDeepLinkProtocols
} = require('./deepLink');
const {
  createBadgedTrayIcon,
  createTrayManager,
  DESKTOP_PREFS_CHANNELS,
  formatBadgeText,
  renderBadgedTrayPng
} = require('./trayManager');
const {getMainWindowOptions} = require('./windowShell');
const {
  createWindowStateManager,
  isBoundsVisibleOnDisplays,
  loadWindowState,
  WINDOW_STATE_FILENAME
} = require('./windowState');

function createWindowMock({
  bounds = {x: 120, y: 80, width: 1360, height: 880},
  normalBounds = null,
  maximized = false,
  fullScreen = false,
  minimized = false,
  visible = true,
  focused = true
} = {}) {
  const emitter = new EventEmitter();
  let curBounds = {...bounds};
  let curNormalBounds = normalBounds ? {...normalBounds} : {...bounds};
  let isMaximizedState = maximized;
  let isFullScreenState = fullScreen;
  let isMinimizedState = minimized;
  let isVisibleState = visible;
  let isFocusedState = focused;

  return {
    on:              vi.fn((event, handler) => emitter.on(event, handler)),
    removeListener:  vi.fn((event, handler) => emitter.removeListener(event, handler)),
    emit:            (event, ...args) => emitter.emit(event, ...args),
    listenerCount:   (event) => emitter.listenerCount(event),
    isDestroyed:     vi.fn(() => false),
    isVisible:       vi.fn(() => isVisibleState),
    isFocused:       vi.fn(() => isFocusedState),
    isMinimized:     vi.fn(() => isMinimizedState),
    isMaximized:     vi.fn(() => isMaximizedState),
    isFullScreen:    vi.fn(() => isFullScreenState),
    getBounds:       vi.fn(() => ({...curBounds})),
    getNormalBounds: vi.fn(() => ({...curNormalBounds})),
    maximize:        vi.fn(() => {
      isMaximizedState = true;
    }),
    setFullScreen:   vi.fn((flag) => {
      isFullScreenState = Boolean(flag);
    }),
    show:            vi.fn(() => {
      isVisibleState = true;
      emitter.emit('show');
    }),
    hide:            vi.fn(() => {
      isVisibleState = false;
      isFocusedState = false;
      emitter.emit('hide');
    }),
    focus:           vi.fn(() => {
      isFocusedState = true;
    }),
    restore:         vi.fn(() => {
      isMinimizedState = false;
    }),
    setBoundsState(next) {
      curBounds = {...curBounds, ...next};
      if(!isMaximizedState && !isFullScreenState) {
        curNormalBounds = {...curBounds};
      }
    },
    setFlags(next) {
      if(next.maximized !== undefined) isMaximizedState = next.maximized;
      if(next.fullScreen !== undefined) isFullScreenState = next.fullScreen;
      if(next.minimized !== undefined) isMinimizedState = next.minimized;
      if(next.visible !== undefined) isVisibleState = next.visible;
      if(next.focused !== undefined) isFocusedState = next.focused;
    }
  };
}

describe('Window state persistence', () => {
  it('persists bounds, maximized and fullscreen flags, and restores them through windowShell', async() => {
    const dir = await mkdtemp(path.join(tmpdir(), 'ugram-winstate-'));
    const statePath = path.join(dir, WINDOW_STATE_FILENAME);
    const screen = {
      getAllDisplays: () => [
        {workArea: {x: 0, y: 0, width: 1920, height: 1040}}
      ]
    };

    const manager1 = createWindowStateManager({statePath, screen, debounceMs: 25});
    expect(manager1.getState()).toEqual({
      width:        1280,
      height:       860,
      isMaximized:  false,
      isFullScreen: false
    });

    const win1 = createWindowMock({bounds: {x: 160, y: 90, width: 1440, height: 920}});
    manager1.manage(win1);

    win1.setBoundsState({x: 200, y: 110, width: 1500, height: 940});
    win1.emit('move');
    win1.emit('resize');

    await new Promise((resolve) => setTimeout(resolve, 60));

    const persisted1 = JSON.parse(await readFile(statePath, 'utf8'));
    expect(persisted1).toEqual({
      x:            200,
      y:            110,
      width:        1500,
      height:       940,
      isMaximized:  false,
      isFullScreen: false
    });

    // Maximize should preserve normal bounds while recording isMaximized: true
    win1.setFlags({maximized: true});
    win1.setBoundsState({x: 0, y: 0, width: 1920, height: 1040});
    win1.emit('maximize');
    win1.emit('close');

    const persisted2 = JSON.parse(await readFile(statePath, 'utf8'));
    expect(persisted2).toEqual({
      x:            200,
      y:            110,
      width:        1500,
      height:       940,
      isMaximized:  true,
      isFullScreen: false
    });
    manager1.destroy();
    expect(win1.listenerCount('resize')).toBe(0);
    expect(win1.listenerCount('close')).toBe(0);

    // Reload on startup and apply to getMainWindowOptions + new window
    const manager2 = createWindowStateManager({statePath, screen});
    const options = getMainWindowOptions({
      platform:    'linux',
      preloadPath: '/tmp/preload.js',
      devTools:    false,
      windowState: manager2.getState()
    });
    expect(options).toMatchObject({
      x:      200,
      y:      110,
      width:  1500,
      height: 940
    });

    const win2 = createWindowMock();
    manager2.manage(win2);
    expect(win2.maximize).toHaveBeenCalledOnce();
    expect(win2.setFullScreen).not.toHaveBeenCalled();
    manager2.destroy();
  });

  it('falls back to 1280x860 default when saved bounds belong to an unplugged monitor', async() => {
    const dir = await mkdtemp(path.join(tmpdir(), 'ugram-winstate-offscreen-'));
    const statePath = path.join(dir, WINDOW_STATE_FILENAME);
    await writeFile(statePath, JSON.stringify({
      x:            2600,
      y:            100,
      width:        1400,
      height:       900,
      isMaximized:  false,
      isFullScreen: false
    }), 'utf8');

    const singleDisplayScreen = {
      getAllDisplays: () => [{workArea: {x: 0, y: 0, width: 1920, height: 1040}}]
    };
    const dualDisplayScreen = {
      getAllDisplays: () => [
        {workArea: {x: 0, y: 0, width: 1920, height: 1040}},
        {workArea: {x: 1920, y: 0, width: 2560, height: 1400}}
      ]
    };

    const dualLoaded = loadWindowState(statePath, {screen: dualDisplayScreen});
    expect(dualLoaded).toEqual({
      x:            2600,
      y:            100,
      width:        1400,
      height:       900,
      isMaximized:  false,
      isFullScreen: false
    });

    const unpluggedLoaded = loadWindowState(statePath, {screen: singleDisplayScreen});
    expect(unpluggedLoaded).toEqual({
      width:        1280,
      height:       860,
      isMaximized:  false,
      isFullScreen: false
    });
    expect(unpluggedLoaded.x).toBeUndefined();
    expect(unpluggedLoaded.y).toBeUndefined();

    expect(isBoundsVisibleOnDisplays({x: -1400, y: 50, width: 1280, height: 860}, [{x: 0, y: 0, width: 1920, height: 1040}])).toBe(false);
  });

  it('restores fullscreen mode on manage() when isFullScreen was persisted', async() => {
    const dir = await mkdtemp(path.join(tmpdir(), 'ugram-winstate-fs-'));
    const statePath = path.join(dir, WINDOW_STATE_FILENAME);
    await writeFile(statePath, JSON.stringify({
      x:            100,
      y:            100,
      width:        1300,
      height:       880,
      isMaximized:  false,
      isFullScreen: true
    }), 'utf8');

    const manager = createWindowStateManager({
      statePath,
      screen: {getAllDisplays: () => [{workArea: {x: 0, y: 0, width: 1920, height: 1080}}]}
    });
    const win = createWindowMock();
    manager.manage(win);
    expect(win.setFullScreen).toHaveBeenCalledWith(true);
    expect(win.maximize).not.toHaveBeenCalled();
    manager.destroy();
  });
});

describe('tg:// and ugram:// deep links', () => {
  it('registers tg and ugram protocol handlers in packaged and dev modes', () => {
    const appPackaged = {setAsDefaultProtocolClient: vi.fn(() => true)};
    const packagedRes = registerDeepLinkProtocols(appPackaged, {defaultApp: false});
    expect(packagedRes).toEqual({tg: true, ugram: true});
    expect(appPackaged.setAsDefaultProtocolClient).toHaveBeenCalledWith('tg');
    expect(appPackaged.setAsDefaultProtocolClient).toHaveBeenCalledWith('ugram');

    const appDev = {setAsDefaultProtocolClient: vi.fn(() => true)};
    const devRes = registerDeepLinkProtocols(appDev, {
      defaultApp: true,
      execPath:   '/usr/bin/electron',
      argv:       ['/usr/bin/electron', './electron/main.js']
    });
    expect(devRes).toEqual({tg: true, ugram: true});
    expect(appDev.setAsDefaultProtocolClient).toHaveBeenCalledWith('tg', '/usr/bin/electron', [path.resolve('./electron/main.js')]);
    expect(appDev.setAsDefaultProtocolClient).toHaveBeenCalledWith('ugram', '/usr/bin/electron', [path.resolve('./electron/main.js')]);
  });

  it('extracts and normalizes tg:// and ugram:// URLs while ignoring internal ugram://app', () => {
    expect(extractDeepLinkFromArgv(['ugram', '--flag', 'ugram://app/index.html'])).toBeNull();
    expect(extractDeepLinkFromArgv(['ugram', '"tg://resolve?domain=durov"'])).toBe('tg://resolve?domain=durov');
    expect(extractDeepLinkFromArgv(['ugram', 'ugram://join?invite=abc123'])).toBe('ugram://join?invite=abc123');

    expect(normalizeDeepLinkUrl('ugram://app/shell.html')).toBeNull();
    expect(normalizeDeepLinkUrl('tg://resolve?domain=durov')).toEqual({
      rawUrl:    'tg://resolve?domain=durov',
      targetUrl: 'tg://resolve?domain=durov',
      mode:      'telegram'
    });
    expect(normalizeDeepLinkUrl('ugram://resolve?domain=durov')).toEqual({
      rawUrl:    'ugram://resolve?domain=durov',
      targetUrl: 'tg://resolve?domain=durov',
      mode:      'telegram'
    });
    expect(normalizeDeepLinkUrl('ugram://tg/join?invite=xyz')).toEqual({
      rawUrl:    'ugram://tg/join?invite=xyz',
      targetUrl: 'tg://join?invite=xyz',
      mode:      'telegram'
    });
    expect(normalizeDeepLinkUrl('ugram://whatsapp')).toEqual({
      rawUrl:    'ugram://whatsapp',
      targetUrl: null,
      mode:      'whatsapp'
    });
  });

  it('queues deep links until Telegram view finishes loading, then routes and focuses window', async() => {
    const wcEmitter = new EventEmitter();
    let loading = true;
    const tgWc = {
      isDestroyed:       () => false,
      isLoading:         () => loading,
      getURL:            () => (loading ? '' : 'http://localhost:8080/'),
      on:                vi.fn((event, fn) => wcEmitter.on(event, fn)),
      removeListener:    vi.fn((event, fn) => wcEmitter.removeListener(event, fn)),
      executeJavaScript: vi.fn(async() => true)
    };

    const routeCrossLink = vi.fn(async() => true);
    const focusWorkspace = vi.fn(async() => ({}));
    const multimodal = {
      getWebContents: () => tgWc,
      routeCrossLink,
      focusWorkspace
    };
    const win = createWindowMock({visible: false, minimized: true, focused: false});
    let currentMultimodal = null;

    const manager = createDeepLinkManager({
      getWindow:     () => win,
      getMultimodal: () => currentMultimodal,
      readyPollMs:   10
    });

    // Cold launch before window/multimodal exist
    expect(manager.handleArgv(['ugram', 'tg://resolve?domain=ugram_news'])).toBe('tg://resolve?domain=ugram_news');
    expect(manager.getPendingUrl()).toBe('tg://resolve?domain=ugram_news');
    expect(routeCrossLink).not.toHaveBeenCalled();

    // Multimodal attaches while Telegram is still loading
    currentMultimodal = multimodal;
    manager.attachToMultimodal(multimodal);
    expect(routeCrossLink).not.toHaveBeenCalled();

    // Telegram finishes loading -> queued link dispatches & focuses window
    loading = false;
    wcEmitter.emit('did-finish-load');
    await vi.waitFor(() => {
      expect(routeCrossLink).toHaveBeenCalledWith('tg://resolve?domain=ugram_news', {
        sourceMode: 'deep-link',
        force:      true
      });
    });

    expect(manager.getPendingUrl()).toBeNull();
    expect(win.restore).toHaveBeenCalledOnce();
    expect(win.show).toHaveBeenCalledOnce();
    expect(win.focus).toHaveBeenCalledOnce();

    // Subsequent open-url / second-instance workspace switch routes immediately
    expect(manager.handleUrl('ugram://x')).toBe(true);
    await vi.waitFor(() => {
      expect(focusWorkspace).toHaveBeenCalledWith('x');
    });

    manager.destroy();
  });
});

describe('Cross-platform autostart helper', () => {
  it('manages ~/.config/autostart/ugram.desktop on Linux', async() => {
    const dir = await mkdtemp(path.join(tmpdir(), 'ugram-autostart-'));
    const env = {XDG_CONFIG_HOME: dir};

    const autostart = createAutostartManager({
      platform: 'linux',
      env,
      execPath: '/opt/Ugram App/ugram'
    });

    const expectedPath = path.join(dir, 'autostart', LINUX_AUTOSTART_FILENAME);
    expect(autostart.getDesktopEntryPath()).toBe(expectedPath);
    expect(getLinuxAutostartPath({env})).toBe(expectedPath);
    expect(autostart.isEnabled()).toBe(false);

    expect(autostart.setEnabled(true)).toBe(true);
    expect(autostart.isEnabled()).toBe(true);

    const content = await readFile(expectedPath, 'utf8');
    expect(content).toContain('[Desktop Entry]');
    expect(content).toContain('Exec="/opt/Ugram App/ugram"');
    expect(content).toContain('X-GNOME-Autostart-enabled=true');

    expect(autostart.setEnabled(false)).toBe(false);
    expect(autostart.isEnabled()).toBe(false);
    await expect(stat(expectedPath)).rejects.toThrow();
  });

  it('uses app.setLoginItemSettings on macOS and Windows', () => {
    let openAtLogin = false;
    const app = {
      getLoginItemSettings: vi.fn(() => ({openAtLogin})),
      setLoginItemSettings: vi.fn((settings) => {
        openAtLogin = Boolean(settings.openAtLogin);
      })
    };

    const macAutostart = createAutostartManager({app, platform: 'darwin'});
    expect(macAutostart.isEnabled()).toBe(false);
    expect(macAutostart.setEnabled(true)).toBe(true);
    expect(app.setLoginItemSettings).toHaveBeenCalledWith({openAtLogin: true});
    expect(macAutostart.isEnabled()).toBe(true);

    const winAutostart = createAutostartManager({app, platform: 'win32'});
    expect(winAutostart.setEnabled(false)).toBe(false);
    expect(app.setLoginItemSettings).toHaveBeenCalledWith({openAtLogin: false});
  });
});

describe('Tray unread badge, minimize-to-tray, autostart menu & desktopPrefs IPC', () => {
  it('renders valid PNG badge overlays and updates tray icon + dock badge count', async() => {
    const dir = await mkdtemp(path.join(tmpdir(), 'ugram-tray-badge-'));
    const iconPath = path.join(dir, 'icon.png');
    await writeFile(iconPath, Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    const prefsPath = path.join(dir, 'ugram-desktop-prefs.json');

    expect(formatBadgeText(0)).toBe('');
    expect(formatBadgeText(7)).toBe('7');
    expect(formatBadgeText(99)).toBe('99');
    expect(formatBadgeText(142)).toBe('99+');

    const png = renderBadgedTrayPng({count: 15});
    expect(Buffer.isBuffer(png)).toBe(true);
    expect(png.subarray(0, 8)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    expect(png.includes(Buffer.from('IHDR'))).toBe(true);
    expect(png.includes(Buffer.from('IDAT'))).toBe(true);
    expect(png.includes(Buffer.from('IEND'))).toBe(true);

    const trayInstances = [];
    const builtTemplates = [];
    class FakeTray extends EventEmitter {
      constructor(icon) {
        super();
        this.icon = icon;
        this.setToolTip = vi.fn();
        this.setContextMenu = vi.fn();
        this.setImage = vi.fn((nextIcon) => {
          this.icon = nextIcon;
        });
        this.destroy = vi.fn();
        trayInstances.push(this);
      }
    }

    const Menu = {
      buildFromTemplate: vi.fn((template) => {
        builtTemplates.push(template);
        return {items: template};
      })
    };

    const dataUrls = [];
    const nativeImage = {
      createFromPath:    vi.fn((filePath) => ({
        filePath,
        isEmpty: () => false,
        resize:  vi.fn((dims) => ({kind: 'base', filePath, dims}))
      })),
      createFromDataURL: vi.fn((dataUrl) => {
        dataUrls.push(dataUrl);
        return {kind: 'badged', dataUrl, isEmpty: () => false};
      })
    };

    const standaloneIcon = createBadgedTrayIcon({nativeImage, count: 3, platform: 'linux'});
    expect(standaloneIcon.kind).toBe('badged');
    expect(dataUrls[0].startsWith('data:image/png;base64,')).toBe(true);

    const ipcHandlers = new Map();
    const ipcMain = {
      handle:        vi.fn((ch, fn) => ipcHandlers.set(ch, fn)),
      removeHandler: vi.fn((ch) => ipcHandlers.delete(ch))
    };

    const app = {
      quit:          vi.fn(),
      setBadgeCount: vi.fn()
    };

    let autostartEnabled = false;
    const autostart = {
      isEnabled:  vi.fn(() => autostartEnabled),
      setEnabled: vi.fn((next) => {
        autostartEnabled = Boolean(next);
        return autostartEnabled;
      })
    };

    const mainWindow = createWindowMock({visible: true, focused: true});
    const manager = createTrayManager({
      app,
      Tray:     FakeTray,
      Menu,
      nativeImage,
      ipcMain,
      mainWindow,
      autostart,
      iconPaths: [iconPath],
      prefsPath,
      platform: 'linux'
    });

    expect(app.setBadgeCount).toHaveBeenCalledWith(0);

    // Unread update draws badged icon and updates dock badge
    manager.updateFromMultimodalState({
      activeMode: 'telegram',
      views:      {
        telegram: {unreadCount: 5},
        x:        {unreadCount: 0},
        whatsapp: {unreadCount: 4},
        reddit:   {unreadCount: 0}
      }
    });
    expect(app.setBadgeCount).toHaveBeenCalledWith(9);
    expect(trayInstances[0].setImage).toHaveBeenCalledTimes(1);
    expect(trayInstances[0].icon.kind).toBe('badged');
    expect(manager.getState().badgeText).toBe('9');

    // Clearing unreads restores base icon and badge count 0
    manager.updateFromMultimodalState({
      activeMode: 'telegram',
      views:      {
        telegram: {unreadCount: 0},
        x:        {unreadCount: 0},
        whatsapp: {unreadCount: 0},
        reddit:   {unreadCount: 0}
      }
    });
    expect(app.setBadgeCount).toHaveBeenLastCalledWith(0);
    expect(trayInstances[0].icon.kind).toBe('base');

    // Tray menu includes Close to Tray, Minimize to Tray, Start on Login
    const menu = builtTemplates.at(-1);
    const minItem = menu.find((item) => item.label === 'Minimize to Tray');
    const loginItem = menu.find((item) => item.label === 'Start on Login');
    expect(minItem).toMatchObject({type: 'checkbox', checked: false});
    expect(loginItem).toMatchObject({type: 'checkbox', checked: false});

    // When minimizeToTray is disabled, minimize event is not intercepted
    const minEventOff = {preventDefault: vi.fn()};
    mainWindow.emit('minimize', minEventOff);
    expect(minEventOff.preventDefault).not.toHaveBeenCalled();
    expect(mainWindow.hide).not.toHaveBeenCalled();

    // Toggle Minimize to Tray + Start on Login via IPC
    const getPrefs = ipcHandlers.get(DESKTOP_PREFS_CHANNELS.get);
    const setPrefs = ipcHandlers.get(DESKTOP_PREFS_CHANNELS.set);
    expect(getPrefs()).toEqual({
      closeToTray:    true,
      minimizeToTray: false,
      startOnLogin:   false
    });

    const updatedPrefs = setPrefs({}, {minimizeToTray: true, startOnLogin: true});
    expect(updatedPrefs).toEqual({
      closeToTray:    true,
      minimizeToTray: true,
      startOnLogin:   true
    });
    expect(autostart.setEnabled).toHaveBeenCalledWith(true);

    // Persisted JSON has minimizeToTray: true
    const savedPrefs = JSON.parse(await readFile(prefsPath, 'utf8'));
    expect(savedPrefs).toEqual({
      closeToTray:    true,
      minimizeToTray: true
    });

    // Minimize event is now intercepted and hides to tray
    const minEventOn = {preventDefault: vi.fn()};
    mainWindow.emit('minimize', minEventOn);
    expect(minEventOn.preventDefault).toHaveBeenCalledOnce();
    expect(mainWindow.hide).toHaveBeenCalledOnce();

    // Cleanup removes IPC handlers and minimize listener
    manager.destroy();
    expect(ipcHandlers.size).toBe(0);
    expect(mainWindow.listenerCount('minimize')).toBe(0);
  });
});
