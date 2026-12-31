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

const VIEWPORT_PRESETS = Object.freeze({
  phone:              Object.freeze({name: 'phone', width: 390, height: 844, minWidth: 320, minHeight: 568}),
  mobile:             Object.freeze({name: 'mobile', width: 390, height: 844, minWidth: 320, minHeight: 568}),
  'phone-lg':         Object.freeze({name: 'phone-lg', width: 412, height: 915, minWidth: 320, minHeight: 568}),
  android:            Object.freeze({name: 'android', width: 412, height: 915, minWidth: 320, minHeight: 568}),
  tablet:             Object.freeze({name: 'tablet', width: 820, height: 1180, minWidth: 600, minHeight: 600}),
  'tablet-landscape': Object.freeze({name: 'tablet-landscape', width: 1024, height: 768, minWidth: 600, minHeight: 600}),
  desktop:            Object.freeze({name: 'desktop', width: 1280, height: 860, minWidth: 900, minHeight: 640})
});

function parseViewportSpec(raw) {
  if(typeof raw !== 'string') {
    return null;
  }
  const value = raw.trim().toLowerCase();
  if(!value) {
    return null;
  }
  if(Object.prototype.hasOwnProperty.call(VIEWPORT_PRESETS, value)) {
    return VIEWPORT_PRESETS[value];
  }
  const match = value.match(/^(\d{3,4})x(\d{3,4})$/);
  if(match) {
    const width = Math.max(320, Math.min(3840, Number(match[1])));
    const height = Math.max(480, Math.min(2160, Number(match[2])));
    return {
      name:      `${width}x${height}`,
      width,
      height,
      minWidth:  Math.min(width, 900),
      minHeight: Math.min(height, 640)
    };
  }
  return null;
}

const VIEWPORT_FLAG_PRESETS = Object.freeze({
  '--phone':            VIEWPORT_PRESETS.phone,
  '--mobile':           VIEWPORT_PRESETS.mobile,
  '--android':          VIEWPORT_PRESETS.android,
  '--phone-lg':         VIEWPORT_PRESETS['phone-lg'],
  '--tablet':           VIEWPORT_PRESETS.tablet,
  '--tablet-landscape': VIEWPORT_PRESETS['tablet-landscape'],
  '--desktop':          VIEWPORT_PRESETS.desktop
});

function isViewportFlag(arg) {
  if(typeof arg !== 'string') {
    return false;
  }
  const value = arg.trim();
  return Object.prototype.hasOwnProperty.call(VIEWPORT_FLAG_PRESETS, value) ||
    value === '--viewport' ||
    value.startsWith('--viewport=');
}

function parseViewportArg(argv = []) {
  if(!Array.isArray(argv)) {
    return null;
  }
  for(let i = 0; i < argv.length; ++i) {
    const arg = String(argv[i] || '').trim();
    if(Object.prototype.hasOwnProperty.call(VIEWPORT_FLAG_PRESETS, arg)) {
      return VIEWPORT_FLAG_PRESETS[arg];
    }
    if(arg.startsWith('--viewport=')) {
      const parsed = parseViewportSpec(arg.slice('--viewport='.length));
      if(parsed) return parsed;
    }
    if(arg === '--viewport' && i + 1 < argv.length) {
      const parsed = parseViewportSpec(argv[i + 1]);
      if(parsed) return parsed;
    }
  }
  return null;
}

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

function getMainWindowOptions({platform, preloadPath, devTools, darkMode = true, windowState = null, viewport = null}) {
  const minWidth = isFiniteNumber(viewport?.minWidth) ? Math.round(viewport.minWidth) : 900;
  const minHeight = isFiniteNumber(viewport?.minHeight) ? Math.round(viewport.minHeight) : 640;
  const width = isFiniteNumber(viewport?.width)
    ? Math.max(minWidth, Math.round(viewport.width))
    : (isFiniteNumber(windowState?.width) && windowState.width > 0
      ? Math.max(minWidth, Math.round(windowState.width))
      : 1280);
  const height = isFiniteNumber(viewport?.height)
    ? Math.max(minHeight, Math.round(viewport.height))
    : (isFiniteNumber(windowState?.height) && windowState.height > 0
      ? Math.max(minHeight, Math.round(windowState.height))
      : 860);

  const options = {
    width,
    height,
    minWidth,
    minHeight,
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

  if(!viewport && isFiniteNumber(windowState?.x) && isFiniteNumber(windowState?.y)) {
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
  isViewportFlag,
  parseViewportArg,
  parseViewportSpec,
  registerWindowShellIpc,
  VIEWPORT_FLAG_PRESETS,
  VIEWPORT_PRESETS,
  WINDOW_SHELL_CHANNELS
};
