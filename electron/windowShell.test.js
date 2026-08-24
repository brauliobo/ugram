import {describe, expect, it, vi} from 'vitest';

const {
  getMacOSTitlebarDragRegionStyle,
  getMainWindowOptions,
  getWindowShellState,
  isMacOS,
  registerWindowShellIpc,
  WINDOW_SHELL_CHANNELS
} = require('./windowShell');

describe('Electron window shell', () => {
  it('recognizes only macOS as the native hidden titlebar platform', () => {
    expect(isMacOS('darwin')).toBe(true);
    expect(isMacOS('win32')).toBe(false);
    expect(isMacOS('linux')).toBe(false);
  });

  it('uses the native inset titlebar and traffic lights on macOS', () => {
    const options = getMainWindowOptions({
      platform:    'darwin',
      preloadPath: '/tmp/preload.js',
      devTools:    true
    });

    expect(options).toMatchObject({
      titleBarStyle:        'hiddenInset',
      trafficLightPosition: {x: 16, y: 16},
      webPreferences:       {
        preload:  '/tmp/preload.js',
        devTools: true,
        sandbox:  true
      }
    });
    expect(options.frame).toBeUndefined();
  });

  it('uses a frameless shell on non-macOS platforms', () => {
    for(const platform of ['linux', 'win32']) {
      const options = getMainWindowOptions({
        platform,
        preloadPath: '/tmp/preload.js',
        devTools:    false
      });

      expect(options).toMatchObject({
        width:          1280,
        height:         860,
        minWidth:       900,
        minHeight:      640,
        show:           false,
        frame:          false,
        autoHideMenuBar: true,
        webPreferences: {
          preload:  '/tmp/preload.js',
          devTools: false,
          sandbox:  true
        }
      });
      expect(options.titleBarStyle).toBeUndefined();
      expect(options.trafficLightPosition).toBeUndefined();
    }
  });

  it('describes the native and custom shell platforms', () => {
    expect(getWindowShellState('darwin')).toEqual({
      platform:        'darwin',
      isCustomWindow: false
    });
    expect(getWindowShellState('linux')).toEqual({
      platform:        'linux',
      isCustomWindow: true
    });
  });

  it('reserves a small top inset for dragging without covering native controls', () => {
    const style = getMacOSTitlebarDragRegionStyle();

    expect(style).toContain('left: 84px');
    expect(style).toContain('height: 16px');
    expect(style).toContain('app-region: drag');
    expect(style).toContain('-webkit-app-region: drag');
  });

  it('routes shell actions to the BrowserWindow owned by the IPC sender', () => {
    const listeners = new Map();
    const ipcMain = {
      on: vi.fn((channel, listener) => listeners.set(channel, listener))
    };
    const firstWindow = {
      close:        vi.fn(),
      minimize:     vi.fn(),
      isMaximized:  vi.fn(() => false),
      maximize:     vi.fn(),
      unmaximize:   vi.fn(),
      isDestroyed:  vi.fn(() => false)
    };
    const secondWindow = {
      close:        vi.fn(),
      minimize:     vi.fn(),
      isMaximized:  vi.fn(() => true),
      maximize:     vi.fn(),
      unmaximize:   vi.fn(),
      isDestroyed:  vi.fn(() => false)
    };
    const BrowserWindow = {
      fromWebContents: vi.fn((sender) => sender.window)
    };

    registerWindowShellIpc(ipcMain, BrowserWindow);

    listeners.get(WINDOW_SHELL_CHANNELS.close)({sender: {window: firstWindow}});
    listeners.get(WINDOW_SHELL_CHANNELS.minimize)({sender: {window: secondWindow}});
    listeners.get(WINDOW_SHELL_CHANNELS.toggleMaximize)({sender: {window: firstWindow}});
    listeners.get(WINDOW_SHELL_CHANNELS.toggleMaximize)({sender: {window: secondWindow}});

    expect(firstWindow.close).toHaveBeenCalledOnce();
    expect(firstWindow.minimize).not.toHaveBeenCalled();
    expect(firstWindow.maximize).toHaveBeenCalledOnce();
    expect(firstWindow.unmaximize).not.toHaveBeenCalled();
    expect(secondWindow.close).not.toHaveBeenCalled();
    expect(secondWindow.minimize).toHaveBeenCalledOnce();
    expect(secondWindow.maximize).not.toHaveBeenCalled();
    expect(secondWindow.unmaximize).toHaveBeenCalledOnce();
    expect(BrowserWindow.fromWebContents).toHaveBeenCalledTimes(4);
  });

  it('ignores IPC events from missing or destroyed windows', () => {
    const listeners = new Map();
    const ipcMain = {
      on: (channel, listener) => listeners.set(channel, listener)
    };
    const destroyedWindow = {
      close:       vi.fn(),
      isDestroyed: () => true
    };
    const BrowserWindow = {
      fromWebContents: () => destroyedWindow
    };

    registerWindowShellIpc(ipcMain, BrowserWindow);

    listeners.get(WINDOW_SHELL_CHANNELS.close)({sender: {}});
    listeners.get(WINDOW_SHELL_CHANNELS.minimize)({});
    listeners.get(WINDOW_SHELL_CHANNELS.toggleMaximize)({sender: {}});

    expect(destroyedWindow.close).not.toHaveBeenCalled();
  });
});
