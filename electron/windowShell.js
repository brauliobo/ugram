const MACOS_PLATFORM = 'darwin';
const MACOS_TITLEBAR_STYLE = 'hiddenInset';

const WINDOW_SHELL_CHANNELS = {
  close:          'ugram-window-close',
  minimize:       'ugram-window-minimize',
  toggleMaximize: 'ugram-window-toggle-maximize'
};

const MACOS_TITLEBAR_DRAG_REGION = {
  top:    0,
  left:   84,
  height: 16
};

function isMacOS(platform) {
  return platform === MACOS_PLATFORM;
}

function getWindowShellState(platform) {
  return {
    platform,
    isCustomWindow: !isMacOS(platform)
  };
}

function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

function getMainWindowOptions({platform, preloadPath, devTools, darkMode = true, windowState = null}) {
  const width = isFiniteNumber(windowState?.width) && windowState.width > 0
    ? Math.max(900, Math.round(windowState.width))
    : 1280;
  const height = isFiniteNumber(windowState?.height) && windowState.height > 0
    ? Math.max(640, Math.round(windowState.height))
    : 860;

  const options = {
    width,
    height,
    minWidth:        900,
    minHeight:       640,
    show:            false,
    title:           'Ugram',
    backgroundColor: darkMode === false ? '#ffffff' : '#181818',
    webPreferences: {
      preload:                     preloadPath,
      contextIsolation:            true,
      nodeIntegration:             false,
      sandbox:                     true,
      webSecurity:                 true,
      allowRunningInsecureContent: false,
      devTools:                    !!devTools
    }
  };

  if(isFiniteNumber(windowState?.x) && isFiniteNumber(windowState?.y)) {
    options.x = Math.round(windowState.x);
    options.y = Math.round(windowState.y);
  }

  if(isMacOS(platform)) {
    options.titleBarStyle = MACOS_TITLEBAR_STYLE;
    options.trafficLightPosition = {x: 16, y: 16};
  } else {
    options.frame = false;
    options.autoHideMenuBar = true;
  }

  return options;
}

function getSenderWindow(event, BrowserWindow) {
  if(!event || !event.sender) {
    return;
  }

  const senderWindow = BrowserWindow.fromWebContents(event.sender);

  if(!senderWindow || senderWindow.isDestroyed()) {
    return;
  }

  return senderWindow;
}

function registerWindowShellIpc(ipcMain, BrowserWindow) {
  ipcMain.on(WINDOW_SHELL_CHANNELS.close, (event) => {
    getSenderWindow(event, BrowserWindow)?.close();
  });

  ipcMain.on(WINDOW_SHELL_CHANNELS.minimize, (event) => {
    getSenderWindow(event, BrowserWindow)?.minimize();
  });

  ipcMain.on(WINDOW_SHELL_CHANNELS.toggleMaximize, (event) => {
    const senderWindow = getSenderWindow(event, BrowserWindow);

    if(!senderWindow) {
      return;
    }

    if(senderWindow.isMaximized()) {
      senderWindow.unmaximize();
    } else {
      senderWindow.maximize();
    }
  });
}

function getMacOSTitlebarDragRegionStyle() {
  const {top, left, height} = MACOS_TITLEBAR_DRAG_REGION;

  return `
body::before {
  content: '';
  position: fixed;
  top: ${top}px;
  right: 0;
  left: ${left}px;
  height: ${height}px;
  z-index: 2147483647;
  user-select: none;
  app-region: drag;
  -webkit-app-region: drag;
}
`;
}

module.exports = {
  getMacOSTitlebarDragRegionStyle,
  getMainWindowOptions,
  getWindowShellState,
  isMacOS,
  registerWindowShellIpc,
  WINDOW_SHELL_CHANNELS
};
