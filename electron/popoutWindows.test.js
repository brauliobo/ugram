// @vitest-environment node

import {EventEmitter} from 'node:events';
import {describe, expect, it, vi} from 'vitest';

const {
  buildChatPopoutUrl,
  buildMediaPopoutUrl,
  createPopoutWindowsManager,
  getPopoutBrowserWindowOptions,
  makeChatPopoutKey,
  makeMediaPopoutKey,
  POPOUT_CHANNELS,
  POPOUT_WINDOW_CONFIG
} = require('./popoutWindows');

function createMockBrowserWindowClass() {
  const instances = [];

  class MockBrowserWindow extends EventEmitter {
    constructor(options) {
      super();
      this.options = options;
      this.destroyed = false;
      this.minimized = false;
      this.visible = true;
      this.webContents = Object.assign(new EventEmitter(), {
        setWindowOpenHandler: vi.fn()
      });
      this.setMenuBarVisibility = vi.fn();
      this.setTitle = vi.fn();
      this.loadURL = vi.fn(() => Promise.resolve());
      this.isDestroyed = vi.fn(() => this.destroyed);
      this.isMinimized = vi.fn(() => this.minimized);
      this.isVisible = vi.fn(() => this.visible);
      this.restore = vi.fn(() => {
        this.minimized = false;
      });
      this.show = vi.fn(() => {
        this.visible = true;
      });
      this.focus = vi.fn();
      this.close = vi.fn(() => {
        this.destroyed = true;
        this.emit('closed');
      });
      instances.push(this);
    }
  }

  return {MockBrowserWindow, instances};
}

function createMockIpcMain() {
  const handlers = new Map();
  return {
    handlers,
    handle: vi.fn((channel, handler) => {
      handlers.set(channel, handler);
    }),
    removeHandler: vi.fn((channel) => {
      handlers.delete(channel);
    })
  };
}

describe('Electron popout windows manager', () => {
  it('builds popout tracking keys and URLs accurately', () => {
    expect(makeChatPopoutKey({peerId: -10012345})).toBe('chat:-10012345:0');
    expect(makeChatPopoutKey({peerId: -10012345, threadId: 42})).toBe('chat:-10012345:42');
    expect(makeChatPopoutKey({peerId: 0})).toBe('');
    expect(makeMediaPopoutKey({peerId: -10012345, mid: 999})).toBe('media:-10012345:999');
    expect(makeMediaPopoutKey({peerId: -10012345})).toBe('');

    expect(buildChatPopoutUrl('http://localhost:8080/index.html', {peerId: -10012345})).toBe(
      'http://localhost:8080/index.html?ugramPopout=chat&peerId=-10012345#-10012345'
    );
    expect(buildChatPopoutUrl('http://localhost:8080/index.html#old', {peerId: -10012345, threadId: 42})).toBe(
      'http://localhost:8080/index.html?ugramPopout=chat&peerId=-10012345&threadId=42#-10012345'
    );
    expect(buildChatPopoutUrl('http://localhost:8080/index.html?test=1', {peerId: 777})).toBe(
      'http://localhost:8080/index.html?test=1&ugramPopout=chat&peerId=777#777'
    );
    expect(buildMediaPopoutUrl('ugram://app/index.html', {peerId: -10012345, mid: 512})).toBe(
      'ugram://app/index.html?ugramPopout=media&peerId=-10012345&mid=512#-10012345'
    );
  });

  it('builds BrowserWindow options sharing the default session with expected sizes', () => {
    const fakeDefaultSession = {id: 'default-session'};
    const chatOpts = getPopoutBrowserWindowOptions({
      kind:        'chat',
      title:       'Design Team',
      preloadPath: '/app/electron/preload.js',
      isDev:       true,
      iconPath:    '/app/icon.png',
      session:     {defaultSession: fakeDefaultSession}
    });
    expect(chatOpts).toMatchObject({
      width:           POPOUT_WINDOW_CONFIG.chat.width,
      height:          POPOUT_WINDOW_CONFIG.chat.height,
      title:           'Design Team',
      backgroundColor: '#181818',
      autoHideMenuBar: true,
      icon:            '/app/icon.png'
    });
    expect(chatOpts.webPreferences.preload).toBe('/app/electron/preload.js');
    expect(chatOpts.webPreferences.session).toBe(fakeDefaultSession);
    expect(chatOpts.webPreferences.partition).toBeUndefined();
    expect(chatOpts.webPreferences.contextIsolation).toBe(true);
    expect(chatOpts.webPreferences.sandbox).toBe(true);
    expect(chatOpts.webPreferences.nodeIntegration).toBe(false);

    const mediaOpts = getPopoutBrowserWindowOptions({
      kind:  'media',
      title: 'localhost:8080'
    });
    expect(mediaOpts).toMatchObject({
      width:           POPOUT_WINDOW_CONFIG.media.width,
      height:          POPOUT_WINDOW_CONFIG.media.height,
      title:           'Ugram',
      backgroundColor: '#000000'
    });
    expect(mediaOpts.webPreferences.partition).toBeUndefined();
  });

  it('opens a chat popout, reuses and focuses an existing one, and cleans up on closed', () => {
    const {MockBrowserWindow, instances} = createMockBrowserWindowClass();
    const manager = createPopoutWindowsManager({
      BrowserWindow: MockBrowserWindow,
      getAppUrl:     () => 'http://localhost:8080/index.html',
      preloadPath:   '/app/electron/preload.js',
      isDev:         false,
      iconPath:      '/app/icon.png'
    });

    const first = manager.openChatPopout({peerId: -100999, title: 'General'});
    expect(first.ok).toBe(true);
    expect(first.reused).toBe(false);
    expect(first.key).toBe('chat:-100999:0');
    expect(first.url).toBe('http://localhost:8080/index.html?ugramPopout=chat&peerId=-100999#-100999');
    expect(instances).toHaveLength(1);
    expect(instances[0].loadURL).toHaveBeenCalledWith(first.url);

    // Simulate minimized + hidden window, then re-open same chat -> focuses existing
    instances[0].minimized = true;
    instances[0].visible = false;
    const second = manager.openChatPopout({peerId: -100999, title: 'General Updated'});
    expect(second.ok).toBe(true);
    expect(second.reused).toBe(true);
    expect(second.window).toBe(instances[0]);
    expect(instances).toHaveLength(1);
    expect(instances[0].restore).toHaveBeenCalledOnce();
    expect(instances[0].show).toHaveBeenCalledOnce();
    expect(instances[0].focus).toHaveBeenCalledOnce();
    expect(instances[0].setTitle).toHaveBeenLastCalledWith('General Updated');

    // Different threadId opens a separate window
    const topicPopout = manager.openChatPopout({peerId: -100999, threadId: 7, title: 'Topic #7'});
    expect(topicPopout.ok).toBe(true);
    expect(topicPopout.reused).toBe(false);
    expect(topicPopout.key).toBe('chat:-100999:7');
    expect(topicPopout.url).toBe('http://localhost:8080/index.html?ugramPopout=chat&peerId=-100999&threadId=7#-100999');
    expect(instances).toHaveLength(2);
    expect(manager.listPopouts()).toHaveLength(2);

    // Closing the first window cleans it from tracking so it can be re-opened fresh
    instances[0].emit('closed');
    expect(manager.getPopout('chat:-100999:0')).toBeNull();
    expect(manager.listPopouts()).toHaveLength(1);

    const reopened = manager.openChatPopout({peerId: -100999, title: 'General'});
    expect(reopened.ok).toBe(true);
    expect(reopened.reused).toBe(false);
    expect(instances).toHaveLength(3);
  });

  it('opens detached media viewer popouts, guards navigation/titles, and closes all on shutdown', () => {
    const {MockBrowserWindow, instances} = createMockBrowserWindowClass();
    const openExternal = vi.fn();
    const manager = createPopoutWindowsManager({
      BrowserWindow: MockBrowserWindow,
      getAppUrl:     () => 'http://localhost:8080/index.html',
      openExternal
    });

    const mediaRes = manager.openMediaPopout({peerId: 12345, mid: 88, title: 'clip.mp4'});
    expect(mediaRes.ok).toBe(true);
    expect(mediaRes.reused).toBe(false);
    expect(mediaRes.key).toBe('media:12345:88');
    expect(mediaRes.url).toBe('http://localhost:8080/index.html?ugramPopout=media&peerId=12345&mid=88#12345');
    expect(instances[0].options.width).toBe(960);
    expect(instances[0].options.height).toBe(720);

    // Duplicate media request focuses existing
    const mediaDup = manager.openMediaPopout({peerId: 12345, mid: 88});
    expect(mediaDup.reused).toBe(true);
    expect(instances[0].focus).toHaveBeenCalledOnce();

    // External navigation is blocked and routed to openExternal
    const navEvent = {preventDefault: vi.fn()};
    instances[0].webContents.emit('will-navigate', navEvent, 'https://evil.example/phish');
    expect(navEvent.preventDefault).toHaveBeenCalledOnce();
    expect(openExternal).toHaveBeenCalledWith('https://evil.example/phish');

    // Same-origin navigation is permitted
    const sameOriginEvent = {preventDefault: vi.fn()};
    instances[0].webContents.emit('will-navigate', sameOriginEvent, 'http://localhost:8080/index.html#12345');
    expect(sameOriginEvent.preventDefault).not.toHaveBeenCalled();

    // Window open handler denies popups and forwards external URLs
    const [[openHandler]] = instances[0].webContents.setWindowOpenHandler.mock.calls;
    expect(openHandler({url: 'https://telegram.org'})).toEqual({action: 'deny'});
    expect(openExternal).toHaveBeenLastCalledWith('https://telegram.org');

    // Title guard rejects localhost regressions
    const titleEvent = {preventDefault: vi.fn()};
    instances[0].emit('page-title-updated', titleEvent, 'localhost:8080');
    expect(titleEvent.preventDefault).toHaveBeenCalledOnce();
    expect(instances[0].setTitle).toHaveBeenLastCalledWith('clip.mp4');

    // Open a chat popout too, then closeAll closes both
    manager.openChatPopout({peerId: 555});
    expect(manager.getOpenWindows()).toHaveLength(2);

    manager.closeAll();
    expect(instances[0].close).toHaveBeenCalledOnce();
    expect(instances[1].close).toHaveBeenCalledOnce();
    expect(manager.getOpenWindows()).toEqual([]);
    expect(manager.listPopouts()).toEqual([]);
  });

  it('registers serializable IPC handlers and removes them on destroy', () => {
    const {MockBrowserWindow} = createMockBrowserWindowClass();
    const ipcMain = createMockIpcMain();

    const manager = createPopoutWindowsManager({
      BrowserWindow: MockBrowserWindow,
      ipcMain,
      getAppUrl:     () => 'ugram://app/index.html'
    });

    expect(ipcMain.handle).toHaveBeenCalledTimes(4);

    const chatIpcResult = ipcMain.handlers.get(POPOUT_CHANNELS.openChat)(null, {
      peerId: -10042,
      title:  'Ops'
    });
    expect(chatIpcResult).toEqual({
      ok:     true,
      key:    'chat:-10042:0',
      kind:   'chat',
      reused: false,
      url:    'ugram://app/index.html?ugramPopout=chat&peerId=-10042#-10042'
    });
    expect(chatIpcResult.window).toBeUndefined();

    const mediaIpcResult = ipcMain.handlers.get(POPOUT_CHANNELS.openMedia)(null, {
      peerId: -10042,
      mid:    12
    });
    expect(mediaIpcResult).toEqual({
      ok:     true,
      key:    'media:-10042:12',
      kind:   'media',
      reused: false,
      url:    'ugram://app/index.html?ugramPopout=media&peerId=-10042&mid=12#-10042'
    });

    const listResult = ipcMain.handlers.get(POPOUT_CHANNELS.list)();
    expect(listResult).toHaveLength(2);

    const closeAllResult = ipcMain.handlers.get(POPOUT_CHANNELS.closeAll)();
    expect(closeAllResult).toEqual({ok: true});
    expect(manager.listPopouts()).toEqual([]);

    manager.destroy();
    expect(ipcMain.removeHandler).toHaveBeenCalledTimes(4);
    expect(ipcMain.handlers.size).toBe(0);
    expect(manager.openChatPopout({peerId: 1})).toEqual({ok: false, error: 'MANAGER_DESTROYED'});
  });
});
