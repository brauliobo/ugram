// @vitest-environment node

import {EventEmitter} from 'node:events';
import {describe, expect, it, vi} from 'vitest';

const {
  APP_TITLE,
  attachPipWindowSupport,
  CLIENT_PIP_FRAME_NAME,
  formatWindowTitle,
  getPipBrowserWindowOptions,
  guardWindowTitle,
  isLocalhostTitle,
  isPipWindowOpenRequest,
  parsePipFeatures,
  parseTelegramNotificationCount,
  PIP_CHANNELS,
  registerPipIpc,
  sanitizeAppTitle,
  VIDEO_PIP_FRAME_NAME
} = require('./pipWindow');

describe('Electron PiP window and title sanitization', () => {
  it('identifies and sanitizes localhost and legacy Telegram titles to Ugram', () => {
    expect(isLocalhostTitle('')).toBe(true);
    expect(isLocalhostTitle('localhost:18181')).toBe(true);
    expect(isLocalhostTitle('http://localhost:18181/index.html')).toBe(true);
    expect(isLocalhostTitle('127.0.0.1:8080')).toBe(true);
    expect(isLocalhostTitle('ugram://app')).toBe(true);
    expect(isLocalhostTitle('about:blank')).toBe(true);
    expect(isLocalhostTitle('Ugram')).toBe(false);

    expect(sanitizeAppTitle('localhost:18181')).toBe(APP_TITLE);
    expect(sanitizeAppTitle('http://localhost:18181/shell.html')).toBe(APP_TITLE);
    expect(sanitizeAppTitle('ugram://app')).toBe(APP_TITLE);
    expect(sanitizeAppTitle('about:blank')).toBe(APP_TITLE);
    expect(sanitizeAppTitle('Telegram')).toBe(APP_TITLE);
    expect(sanitizeAppTitle('Telegram Web')).toBe(APP_TITLE);
    expect(sanitizeAppTitle('Telegram Web K')).toBe(APP_TITLE);
    expect(sanitizeAppTitle('3 notifications — Ugram')).toBe('3 notifications — Ugram');
    expect(sanitizeAppTitle('(5) Ugram')).toBe('(5) Ugram');
    expect(sanitizeAppTitle('Demo caption line')).toBe('Demo caption line');
    expect(sanitizeAppTitle('vacation_2026.mp4')).toBe('vacation_2026.mp4');
  });

  it('parses notification counts and formats main window titles cleanly', () => {
    expect(parseTelegramNotificationCount('Ugram')).toBe(0);
    expect(parseTelegramNotificationCount('1 notification — Ugram')).toBe(1);
    expect(parseTelegramNotificationCount('12 notifications — Ugram')).toBe(12);
    expect(parseTelegramNotificationCount('(4) Ugram')).toBe(4);
    expect(formatWindowTitle({totalUnread: 0})).toBe('Ugram');
    expect(formatWindowTitle({totalUnread: 7})).toBe('(7) Ugram');
  });

  it('allows only about:blank PiP window requests and clamps dimensions safely', () => {
    expect(isPipWindowOpenRequest({url: 'about:blank', frameName: VIDEO_PIP_FRAME_NAME})).toBe('video');
    expect(isPipWindowOpenRequest({url: '', frameName: CLIENT_PIP_FRAME_NAME})).toBe('client');
    expect(isPipWindowOpenRequest({url: 'https://evil.example', frameName: VIDEO_PIP_FRAME_NAME})).toBeNull();
    expect(isPipWindowOpenRequest({url: 'about:blank', frameName: '_blank'})).toBeNull();

    expect(parsePipFeatures('width=640,height=360', 'video')).toEqual({
      width:     640,
      height:    360,
      minWidth:  260,
      minHeight: 150
    });
    expect(parsePipFeatures('width=50,height=9999', 'video')).toEqual({
      width:     260,
      height:    720,
      minWidth:  260,
      minHeight: 150
    });

    const opts = getPipBrowserWindowOptions({
      kind:     'video',
      features: 'width=480,height=270',
      isDev:    false,
      iconPath: '/tmp/ugram.png'
    });
    expect(opts).toMatchObject({
      width:           480,
      height:          270,
      frame:           false,
      alwaysOnTop:     true,
      title:           'Ugram',
      backgroundColor: '#000000',
      autoHideMenuBar: true,
      icon:            '/tmp/ugram.png'
    });
  });

  it('guards window titles against localhost and Telegram regressions', () => {
    const win = Object.assign(new EventEmitter(), {
      setTitle: vi.fn()
    });
    const dispose = guardWindowTitle(win);

    const localhostEvent = {preventDefault: vi.fn()};
    win.emit('page-title-updated', localhostEvent, 'localhost:18181');
    expect(localhostEvent.preventDefault).toHaveBeenCalledOnce();
    expect(win.setTitle).toHaveBeenCalledWith('Ugram');

    const telegramEvent = {preventDefault: vi.fn()};
    win.emit('page-title-updated', telegramEvent, 'Telegram Web');
    expect(telegramEvent.preventDefault).toHaveBeenCalledOnce();
    expect(win.setTitle).toHaveBeenLastCalledWith('Ugram');

    const cleanEvent = {preventDefault: vi.fn()};
    win.emit('page-title-updated', cleanEvent, '(2) Ugram');
    expect(cleanEvent.preventDefault).not.toHaveBeenCalled();

    dispose();
  });

  it('configures frameless Ugram PiP child windows, denies external popups, and cleans up on opener destroy', () => {
    const wc = Object.assign(new EventEmitter(), {
      setWindowOpenHandler: vi.fn()
    });
    const openExternal = vi.fn();
    const support = attachPipWindowSupport({
      webContents: wc,
      isDev:       false,
      iconPath:    '/tmp/ugram.png',
      openExternal
    });

    const [[handler]] = wc.setWindowOpenHandler.mock.calls;

    const pipResponse = handler({
      url:       'about:blank',
      frameName: VIDEO_PIP_FRAME_NAME,
      features:  'width=480,height=270'
    });
    expect(pipResponse.action).toBe('allow');
    expect(pipResponse.overrideBrowserWindowOptions).toMatchObject({
      frame:       false,
      alwaysOnTop: true,
      title:       'Ugram',
      icon:        '/tmp/ugram.png'
    });

    const externalResponse = handler({url: 'https://example.com/watch', frameName: '_blank'});
    expect(externalResponse).toEqual({action: 'deny'});
    expect(openExternal).toHaveBeenCalledWith('https://example.com/watch');

    const childWc = Object.assign(new EventEmitter(), {
      setZoomLevel:             vi.fn(),
      setZoomFactor:            vi.fn(),
      setVisualZoomLevelLimits: vi.fn(() => Promise.resolve()),
      setWindowOpenHandler:     vi.fn()
    });
    const childWindow = Object.assign(new EventEmitter(), {
      setMenuBarVisibility:      vi.fn(),
      setAlwaysOnTop:            vi.fn(),
      setVisibleOnAllWorkspaces: vi.fn(),
      setTitle:                  vi.fn(),
      isDestroyed:               vi.fn(() => false),
      close:                     vi.fn(),
      webContents:               childWc
    });

    wc.emit('did-create-window', childWindow, {url: 'about:blank', frameName: VIDEO_PIP_FRAME_NAME});
    expect(childWindow.setAlwaysOnTop).toHaveBeenCalledWith(true, 'floating');
    expect(childWindow.setTitle).toHaveBeenCalledWith('Ugram');
    expect(support.getOpenWindows()).toEqual([childWindow]);

    // Child window blocks external navigation and localhost title changes
    const navEvent = {preventDefault: vi.fn()};
    childWc.emit('will-navigate', navEvent, 'https://evil.example/');
    expect(navEvent.preventDefault).toHaveBeenCalledOnce();

    const titleEvent = {preventDefault: vi.fn()};
    childWindow.emit('page-title-updated', titleEvent, 'localhost:18181');
    expect(titleEvent.preventDefault).toHaveBeenCalledOnce();
    expect(childWindow.setTitle).toHaveBeenLastCalledWith('Ugram');

    const blankTitleEvent = {preventDefault: vi.fn()};
    childWindow.emit('page-title-updated', blankTitleEvent, 'about:blank');
    expect(blankTitleEvent.preventDefault).toHaveBeenCalledOnce();
    expect(childWindow.setTitle).toHaveBeenLastCalledWith('Ugram');

    const videoTitleEvent = {preventDefault: vi.fn()};
    childWindow.emit('page-title-updated', videoTitleEvent, 'First caption line');
    expect(videoTitleEvent.preventDefault).not.toHaveBeenCalled();

    const filenameTitleEvent = {preventDefault: vi.fn()};
    childWindow.emit('page-title-updated', filenameTitleEvent, 'demo_clip.mp4');
    expect(filenameTitleEvent.preventDefault).not.toHaveBeenCalled();

    // Destroying opener closes active PiP windows
    wc.emit('destroyed');
    expect(childWindow.close).toHaveBeenCalledOnce();
    expect(support.getOpenWindows()).toEqual([]);
  });

  it('registers focusMain IPC to restore and focus the main window', () => {
    const ipc = new EventEmitter();
    const mainWindow = {
      isDestroyed: vi.fn(() => false),
      isMinimized: vi.fn(() => true),
      isVisible:   vi.fn(() => false),
      restore:     vi.fn(),
      show:        vi.fn(),
      focus:       vi.fn()
    };

    const dispose = registerPipIpc(ipc, () => mainWindow);
    ipc.emit(PIP_CHANNELS.focusMain);

    expect(mainWindow.restore).toHaveBeenCalledOnce();
    expect(mainWindow.show).toHaveBeenCalledOnce();
    expect(mainWindow.focus).toHaveBeenCalledOnce();
    dispose();
  });
});
