// @vitest-environment node

import {EventEmitter} from 'node:events';
import {mkdtemp, readFile, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {describe, expect, it, vi} from 'vitest';

const {
  createTrayManager,
  formatTrayTooltip
} = require('./trayManager');

function createMainWindowMock({visible = true, focused = true, minimized = false} = {}) {
  const emitter = new EventEmitter();
  let isVisibleState = visible;
  let isFocusedState = focused;
  let isMinimizedState = minimized;

  const win = {
    on:             vi.fn((event, handler) => emitter.on(event, handler)),
    removeListener: vi.fn((event, handler) => emitter.removeListener(event, handler)),
    emit:           (event, ...args) => emitter.emit(event, ...args),
    listenerCount:  (event) => emitter.listenerCount(event),
    isDestroyed:    vi.fn(() => false),
    isVisible:      vi.fn(() => isVisibleState),
    isFocused:      vi.fn(() => isFocusedState),
    isMinimized:    vi.fn(() => isMinimizedState),
    show:           vi.fn(() => {
      isVisibleState = true;
      emitter.emit('show');
    }),
    hide:           vi.fn(() => {
      isVisibleState = false;
      isFocusedState = false;
      emitter.emit('hide');
    }),
    focus:          vi.fn(() => {
      isFocusedState = true;
    }),
    restore:        vi.fn(() => {
      isMinimizedState = false;
    }),
    setState(next) {
      if(next.visible !== undefined) isVisibleState = next.visible;
      if(next.focused !== undefined) isFocusedState = next.focused;
      if(next.minimized !== undefined) isMinimizedState = next.minimized;
    }
  };

  return win;
}

function createElectronTrayMocks() {
  const trayInstances = [];
  const builtTemplates = [];

  class FakeTray extends EventEmitter {
    constructor(icon) {
      super();
      this.icon = icon;
      this.tooltip = '';
      this.contextMenu = null;
      this.destroyed = false;
      this.setToolTip = vi.fn((value) => {
        this.tooltip = value;
      });
      this.setContextMenu = vi.fn((menu) => {
        this.contextMenu = menu;
      });
      this.destroy = vi.fn(() => {
        this.destroyed = true;
      });
      trayInstances.push(this);
    }
  }

  const Menu = {
    buildFromTemplate: vi.fn((template) => {
      builtTemplates.push(template);
      return {items: template};
    })
  };

  const resizedCalls = [];
  const nativeImage = {
    createFromPath: vi.fn((filePath) => ({
      filePath,
      isEmpty: () => false,
      resize:  vi.fn((dims) => {
        resizedCalls.push({filePath, dims});
        return {filePath, resized: dims};
      })
    }))
  };

  return {
    builtTemplates,
    Menu,
    nativeImage,
    resizedCalls,
    Tray: FakeTray,
    trayInstances
  };
}

async function createTempIconAndPrefs() {
  const dir = await mkdtemp(path.join(tmpdir(), 'ugram-tray-test-'));
  const iconPath = path.join(dir, 'icon.png');
  await writeFile(iconPath, Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  const prefsPath = path.join(dir, 'ugram-desktop-prefs.json');
  return {dir, iconPath, prefsPath};
}

describe('System Tray manager', () => {
  it('creates tray icon resized per platform, builds dynamic menu & tooltip, and updates from multimodal state', async() => {
    const {iconPath, prefsPath} = await createTempIconAndPrefs();
    const mainWindow = createMainWindowMock({visible: true, focused: true});
    const {builtTemplates, Menu, nativeImage, resizedCalls, Tray, trayInstances} = createElectronTrayMocks();
    const multimodal = {
      getState:   vi.fn(() => ({
        activeMode: 'telegram',
        views:      {
          telegram: {unreadCount: 0},
          x:        {unreadCount: 0},
          whatsapp: {unreadCount: 0},
          reddit:   {unreadCount: 0}
        }
      })),
      switchMode: vi.fn(async() => ({}))
    };

    const manager = createTrayManager({
      app:         {quit: vi.fn()},
      Tray,
      Menu,
      nativeImage,
      mainWindow,
      multimodal,
      iconPaths:   [iconPath],
      prefsPath,
      platform:    'linux'
    });

    expect(trayInstances).toHaveLength(1);
    expect(resizedCalls).toEqual([{filePath: iconPath, dims: {width: 22, height: 22}}]);
    expect(trayInstances[0].tooltip).toBe('Ugram');
    expect(manager.getState()).toMatchObject({
      available:     true,
      closeToTray:   true,
      isQuitting:    false,
      iconPath,
      tooltip:       'Ugram',
      activeMode:    'telegram',
      totalUnread:   0,
      windowVisible: true
    });

    const initialMenu = builtTemplates.at(-1);
    expect(initialMenu[0].label).toBe('Hide Ugram');
    expect(initialMenu[2]).toMatchObject({label: 'Telegram', type: 'radio', checked: true});
    expect(initialMenu[3]).toMatchObject({label: 'X', type: 'radio', checked: false});
    expect(initialMenu[4]).toMatchObject({label: 'WhatsApp', type: 'radio', checked: false});
    expect(initialMenu[5]).toMatchObject({label: 'Reddit', type: 'radio', checked: false});
    expect(initialMenu[7]).toMatchObject({label: 'Close to Tray', type: 'checkbox', checked: true});
    expect(initialMenu[8].label).toBe('Quit Ugram');

    manager.updateFromMultimodalState({
      activeMode: 'whatsapp',
      views:      {
        telegram: {unreadCount: 2},
        x:        {unreadCount: 0},
        whatsapp: {unreadCount: 13},
        reddit:   {unreadCount: 0}
      }
    });

    expect(trayInstances[0].tooltip).toBe('Ugram — 15 unread (Telegram: 2, WhatsApp: 13)');
    expect(manager.getState().totalUnread).toBe(15);

    const updatedMenu = builtTemplates.at(-1);
    expect(updatedMenu[2]).toMatchObject({label: 'Telegram (2)', checked: false});
    expect(updatedMenu[4]).toMatchObject({label: 'WhatsApp (13)', checked: true});

    manager.destroy();
    expect(trayInstances[0].destroyed).toBe(true);
    expect(mainWindow.listenerCount('close')).toBe(0);
  });

  it('uses 16x16 icon size on macOS and formats tooltip cleanly', async() => {
    const {iconPath, prefsPath} = await createTempIconAndPrefs();
    const mainWindow = createMainWindowMock();
    const {Menu, nativeImage, resizedCalls, Tray} = createElectronTrayMocks();

    const manager = createTrayManager({
      app:       {quit: vi.fn()},
      Tray,
      Menu,
      nativeImage,
      mainWindow,
      iconPaths: [iconPath],
      prefsPath,
      platform:  'darwin'
    });

    expect(resizedCalls).toEqual([{filePath: iconPath, dims: {width: 16, height: 16}}]);
    expect(formatTrayTooltip({telegram: 0, x: 0, whatsapp: 0, reddit: 0})).toBe('Ugram');
    expect(formatTrayTooltip({telegram: 1, x: 3, whatsapp: 0, reddit: 4})).toBe('Ugram — 8 unread (Telegram: 1, X: 3, Reddit: 4)');
    manager.destroy();
  });

  it('toggles window visibility on tray left-click (hide, show, restore)', async() => {
    const {iconPath, prefsPath} = await createTempIconAndPrefs();
    const mainWindow = createMainWindowMock({visible: true, focused: true, minimized: false});
    const {Menu, nativeImage, Tray, trayInstances} = createElectronTrayMocks();

    const manager = createTrayManager({
      app:       {quit: vi.fn()},
      Tray,
      Menu,
      nativeImage,
      mainWindow,
      iconPaths: [iconPath],
      prefsPath
    });

    const tray = trayInstances[0];

    // Visible & focused -> hide
    tray.emit('click');
    expect(mainWindow.hide).toHaveBeenCalledTimes(1);
    expect(mainWindow.isVisible()).toBe(false);

    // Hidden -> show & focus
    tray.emit('click');
    expect(mainWindow.show).toHaveBeenCalledTimes(1);
    expect(mainWindow.focus).toHaveBeenCalledTimes(1);

    // Minimized -> restore, show & focus
    mainWindow.setState({visible: false, focused: false, minimized: true});
    tray.emit('click');
    expect(mainWindow.restore).toHaveBeenCalledTimes(1);
    expect(mainWindow.show).toHaveBeenCalledTimes(2);
    expect(mainWindow.focus).toHaveBeenCalledTimes(2);

    // Visible but unfocused -> focus without hiding
    mainWindow.setState({visible: true, focused: false, minimized: false});
    tray.emit('click');
    expect(mainWindow.hide).toHaveBeenCalledTimes(1);
    expect(mainWindow.focus).toHaveBeenCalledTimes(3);

    manager.destroy();
  });

  it('intercepts close when closeToTray is true and allows close after markQuitting or Quit Ugram', async() => {
    const {iconPath, prefsPath} = await createTempIconAndPrefs();
    const mainWindow = createMainWindowMock({visible: true, focused: true});
    const {builtTemplates, Menu, nativeImage, Tray} = createElectronTrayMocks();
    const onQuit = vi.fn();

    const manager = createTrayManager({
      app:       {quit: vi.fn()},
      Tray,
      Menu,
      nativeImage,
      mainWindow,
      iconPaths: [iconPath],
      prefsPath,
      onQuit
    });

    const closeEvent1 = {preventDefault: vi.fn()};
    mainWindow.emit('close', closeEvent1);
    expect(closeEvent1.preventDefault).toHaveBeenCalledOnce();
    expect(mainWindow.hide).toHaveBeenCalledOnce();

    // Menu should now offer "Show Ugram"
    expect(builtTemplates.at(-1)[0].label).toBe('Show Ugram');

    // Clicking Quit Ugram calls markQuitting + onQuit
    const quitItem = builtTemplates.at(-1).find((item) => item.label === 'Quit Ugram');
    quitItem.click();
    expect(onQuit).toHaveBeenCalledOnce();
    expect(manager.getState().isQuitting).toBe(true);

    // Subsequent close event is NOT prevented
    const closeEvent2 = {preventDefault: vi.fn()};
    mainWindow.emit('close', closeEvent2);
    expect(closeEvent2.preventDefault).not.toHaveBeenCalled();

    manager.destroy();
  });

  it('persists setCloseToTray(false) to JSON, reloads preference, and allows normal window close', async() => {
    const {iconPath, prefsPath} = await createTempIconAndPrefs();
    const mainWindow = createMainWindowMock({visible: true, focused: true});
    const {Menu, nativeImage, Tray} = createElectronTrayMocks();

    const manager1 = createTrayManager({
      app:       {quit: vi.fn()},
      Tray,
      Menu,
      nativeImage,
      mainWindow,
      iconPaths: [iconPath],
      prefsPath
    });

    const nextState = manager1.setCloseToTray(false);
    expect(nextState.closeToTray).toBe(false);

    const saved = JSON.parse(await readFile(prefsPath, 'utf8'));
    expect(saved).toEqual({closeToTray: false});

    const closeEvent = {preventDefault: vi.fn()};
    mainWindow.emit('close', closeEvent);
    expect(closeEvent.preventDefault).not.toHaveBeenCalled();
    expect(mainWindow.hide).not.toHaveBeenCalled();

    manager1.destroy();

    // New manager instance loads persisted closeToTray: false
    const manager2 = createTrayManager({
      app:       {quit: vi.fn()},
      Tray,
      Menu,
      nativeImage,
      mainWindow: createMainWindowMock(),
      iconPaths:  [iconPath],
      prefsPath
    });
    expect(manager2.getState().closeToTray).toBe(false);
    manager2.destroy();
  });

  it('switches platform mode and reveals window when clicking a platform item in tray menu', async() => {
    const {iconPath, prefsPath} = await createTempIconAndPrefs();
    const mainWindow = createMainWindowMock({visible: false, focused: false, minimized: true});
    const {builtTemplates, Menu, nativeImage, Tray} = createElectronTrayMocks();
    const multimodal = {
      getState:   vi.fn(() => ({activeMode: 'telegram', views: {}})),
      switchMode: vi.fn(async(mode) => ({activeMode: mode}))
    };

    const manager = createTrayManager({
      app:       {quit: vi.fn()},
      Tray,
      Menu,
      nativeImage,
      mainWindow,
      multimodal,
      iconPaths: [iconPath],
      prefsPath
    });

    const menu = builtTemplates.at(-1);
    const redditItem = menu.find((item) => item.label === 'Reddit');
    expect(redditItem).toBeDefined();
    redditItem.click();

    expect(mainWindow.restore).toHaveBeenCalledOnce();
    expect(mainWindow.show).toHaveBeenCalledOnce();
    expect(mainWindow.focus).toHaveBeenCalledOnce();
    expect(multimodal.switchMode).toHaveBeenCalledWith('reddit');

    manager.destroy();
  });

  it('exposes optional Dev Control Mode toggle in tray menu when wired', async() => {
    const {iconPath, prefsPath} = await createTempIconAndPrefs();
    const mainWindow = createMainWindowMock();
    const {builtTemplates, Menu, nativeImage, Tray} = createElectronTrayMocks();
    let enabled = false;
    const onToggleDevControl = vi.fn(async(next) => {
      enabled = Boolean(next);
    });

    const manager = createTrayManager({
      app:                {quit: vi.fn()},
      Tray,
      Menu,
      nativeImage,
      mainWindow,
      iconPaths:          [iconPath],
      prefsPath,
      getDevControlState: () => ({enabled, port: enabled ? 43210 : null}),
      onToggleDevControl
    });

    const initialItem = builtTemplates.at(-1).find((item) => item.label === 'Dev Control Mode');
    expect(initialItem).toMatchObject({type: 'checkbox', checked: false});
    expect(manager.getState().devControl).toEqual({enabled: false, port: null});

    initialItem.click({checked: true});
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(onToggleDevControl).toHaveBeenCalledWith(true);
    const activeItem = builtTemplates.at(-1).find((item) => item.label === 'Dev Control Mode (127.0.0.1:43210)');
    expect(activeItem).toMatchObject({type: 'checkbox', checked: true});
    expect(manager.getState().devControl).toEqual({enabled: true, port: 43210});

    manager.destroy();
  });

  it('gracefully no-ops without throwing when Tray is unavailable or icon files are missing', () => {
    const mainWindow = createMainWindowMock();
    const managerNoTray = createTrayManager({
      app:       {quit: vi.fn()},
      Tray:      null,
      Menu:      null,
      mainWindow,
      iconPaths: ['/nonexistent/ugram-icon.png']
    });

    expect(managerNoTray.getState().available).toBe(false);
    const closeEvent = {preventDefault: vi.fn()};
    mainWindow.emit('close', closeEvent);
    expect(closeEvent.preventDefault).not.toHaveBeenCalled();
    expect(() => managerNoTray.updateFromMultimodalState({activeMode: 'x'})).not.toThrow();
    expect(() => managerNoTray.destroy()).not.toThrow();
  });
});
