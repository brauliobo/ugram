const fs              = require('node:fs/promises');
const path            = require('node:path');
const {pathToFileURL} = require('node:url');

const {
  app,
  BrowserWindow,
  clipboard,
  desktopCapturer,
  dialog,
  ipcMain,
  Menu,
  nativeImage,
  net,
  protocol,
  session,
  Tray,
  WebContentsView
} = require('electron');
const {openExternal} = require('./serviceNavigation');
const {configureDisplayBackend} = require('./displayBackend');
const {isPathInside, isWindowUsable} = require('./multimodalConstants');
const {createMultimodalShell} = require('./multimodalShell');
const {createShareBridge} = require('./shareBridge');
const {startDistServer} = require('./distServer');
const {createTrayManager, resolveIconPath} = require('./trayManager');
const {
  getMacOSTitlebarDragRegionStyle,
  getMainWindowOptions,
  isMacOS,
  registerWindowShellIpc
} = require('./windowShell');

const APP_PROTOCOL   = 'ugram';
const DEV_SERVER_URL = process.env.ELECTRON_DEV_SERVER_URL || 'http://localhost:8080';
const LOAD_FROM_DIST = process.env.ELECTRON_LOAD_DIST === '1';
const DEV_CONTROL_ENABLED = process.env.UGRAM_ELECTRON_DEV_CONTROL === '1';
const DEV_CONTROL_METADATA_PATH = process.env.UGRAM_ELECTRON_DEV_CONTROL_METADATA ||
  path.join(__dirname, '..', 'tmp', 'electron-dev-control.json');

const ALLOW_MULTI_INSTANCE = process.env.UGRAM_ALLOW_MULTI_INSTANCE === '1' ||
  process.env.UGRAM_E2E === '1';

const hasSingleInstanceLock = ALLOW_MULTI_INSTANCE || app.requestSingleInstanceLock();
if(!hasSingleInstanceLock) {
  app.quit();
}

const userDataDir = path.join(app.getPath('appData'), 'ugram');
app.setPath('userData', userDataDir);
app.setName('Ugram');
if(typeof app.setDesktopName === 'function') {
  app.setDesktopName('ugram.desktop');
}
configureDisplayBackend(app.commandLine);
// Keep WebRTC call ringtones and remote audio/video tracks unblocked across Telegram, WhatsApp, and X.
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

protocol.registerSchemesAsPrivileged([{
  scheme:     APP_PROTOCOL,
  privileges: {
    standard:            true,
    secure:              true,
    supportFetchAPI:     true,
    corsEnabled:         true,
    allowServiceWorkers: true,
    stream:              true
  }
}]);

const isDev = !app.isPackaged && !LOAD_FROM_DIST;

let currentMainWindow = null;
let currentMultimodal = null;
let currentShareBridge = null;
let currentTray = null;
let devControl = null;
let distServer = null;

function getDistPath() {
  return path.join(app.getAppPath(), 'dist');
}

function getAppOrigin() {
  if(isDev) {
    return new URL(DEV_SERVER_URL).origin;
  }

  return distServer?.origin || `${APP_PROTOCOL}://app`;
}

function isAllowedAppNavigation(urlString) {
  try {
    const url = new URL(urlString);
    return url.origin === getAppOrigin();
  } catch(error) {
    return false;
  }
}

async function handleAppProtocol(request) {
  const distPath = getDistPath();

  try {
    const url          = new URL(request.url);
    const pathname     = decodeURIComponent(url.pathname);
    const relativePath = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    const filePath     = path.normalize(path.join(distPath, relativePath));

    if(!isPathInside(filePath, distPath)) {
      return new Response('Not found', {status: 404});
    }

    const stat       = await fs.stat(filePath);
    const targetPath = stat.isDirectory() ? path.join(filePath, 'index.html') : filePath;

    return await net.fetch(pathToFileURL(targetPath).toString());
  } catch(error) {
    return new Response('Not found', {status: 404});
  }
}

function showWindow(mainWindow) {
  if(isWindowUsable(mainWindow) && !mainWindow.isVisible()) {
    mainWindow.show();
  }
}

async function waitForDevServer(url) {
  for(let attempt = 0; attempt < 25; ++attempt) {
    try {
      await net.fetch(url);
      return;
    } catch(error) {
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
  }

  throw new Error(`Dev server not reachable at ${url}. Keep \`pnpm start\` running in another terminal — do not suspend it with Ctrl+Z.`);
}

function installMacOSTitlebarDragRegion(mainWindow) {
  if(!isMacOS(process.platform)) {
    return;
  }

  mainWindow.webContents.on('dom-ready', () => {
    mainWindow.webContents.insertCSS(getMacOSTitlebarDragRegionStyle()).catch((error) => {
      console.warn('Failed to install the macOS titlebar drag region:', error);
    });
  });
}

function attachWindowServices(mainWindow, {telegramUrl} = {}) {
  currentShareBridge?.destroy();
  currentMultimodal?.destroy();

  const multimodal = createMultimodalShell({
    mainWindow,
    WebContentsView,
    session,
    Menu,
    ipcMain,
    desktopCapturer,
    dialog,
    openExternal,
    isDev,
    telegramUrl,
    telegramPreloadPath:         path.join(__dirname, 'preload.js'),
    isAllowedTelegramNavigation: isAllowedAppNavigation,
    servicePreloadPath:          path.join(__dirname, 'servicePreload.js'),
    accountsStorePath:           path.join(app.getPath('userData'), 'ugram-multimodal-accounts.json'),
    onStateChange:               (state) => currentTray?.updateFromMultimodalState(state)
  });

  const shareBridge = createShareBridge({
    mainWindow,
    multimodal,
    ipcMain,
    clipboard,
    nativeImage,
    fetchImpl: (url) => net.fetch(url)
  });

  multimodal.setShareHandler((payload) => shareBridge.share(payload));

  currentMainWindow = mainWindow;
  currentMultimodal = multimodal;
  currentShareBridge = shareBridge;

  mainWindow.once('closed', () => {
    if(currentShareBridge === shareBridge) {
      shareBridge.destroy();
      currentShareBridge = null;
    }
    if(currentMultimodal === multimodal) {
      multimodal.destroy();
      currentMultimodal = null;
    }
    if(currentMainWindow === mainWindow) {
      currentMainWindow = null;
    }
  });
}

async function createMainWindow() {
  const origin = getAppOrigin();
  const telegramUrl = isDev ? DEV_SERVER_URL : `${origin}/index.html`;
  const shellUrl = isDev
    ? new URL('/shell.html', DEV_SERVER_URL).toString()
    : `${origin}/shell.html`;

  if(isDev) {
    await waitForDevServer(shellUrl);
  }

  const windowOptions = getMainWindowOptions({
    platform:    process.platform,
    preloadPath: path.join(__dirname, 'preload.js'),
    devTools:    isDev
  });

  if(process.platform === 'linux') {
    const appPath = app.getAppPath();
    const windowIconPath = resolveIconPath([
      path.join(appPath, 'dist/assets/img/android-chrome-192x192.png'),
      path.join(appPath, 'dist/assets/img/favicon-32x32.png'),
      path.join(appPath, 'public/assets/img/android-chrome-192x192.png'),
      path.join(appPath, 'public/assets/img/favicon-32x32.png')
    ]);
    if(windowIconPath) {
      windowOptions.icon = windowIconPath;
    }
  }

  const mainWindow = new BrowserWindow(windowOptions);

  installMacOSTitlebarDragRegion(mainWindow);
  attachWindowServices(mainWindow, {telegramUrl});

  mainWindow.once('ready-to-show', () => showWindow(mainWindow));
  mainWindow.webContents.on('did-fail-load', (_event, code, description, url) => {
    console.error(`Failed to load ${url}: ${description} (${code})`);
    showWindow(mainWindow);
  });

  mainWindow.webContents.setWindowOpenHandler(({url}) => {
    openExternal(url);

    return {action: 'deny'};
  });

  mainWindow.webContents.on('will-navigate', (event, url) => {
    if(isAllowedAppNavigation(url)) {
      return;
    }

    event.preventDefault();
    openExternal(url);
  });

  await mainWindow.loadURL(shellUrl);
  showWindow(mainWindow);

  return mainWindow;
}

async function clearDevOriginStorage() {
  if(!isDev) {
    return;
  }

  // A previous Vite session can leave a service worker intercepting current modules.
  // Keep auth and app state by clearing only this dev origin's worker/cache stores.
  await session.defaultSession.clearStorageData({
    origin:   new URL(DEV_SERVER_URL).origin,
    storages: ['serviceworkers', 'cachestorage']
  });
}

app.on('second-instance', () => {
  const targetWindow = isWindowUsable(currentMainWindow)
    ? currentMainWindow
    : BrowserWindow.getAllWindows().find((win) => isWindowUsable(win));

  if(!targetWindow) {
    if(app.isReady()) {
      void createMainWindow();
    }
    return;
  }

  if(targetWindow.isMinimized()) {
    targetWindow.restore();
  }
  if(!targetWindow.isVisible()) {
    targetWindow.show();
  }
  targetWindow.focus();
});

if(hasSingleInstanceLock) {
app.whenReady().then(async() => {
  await clearDevOriginStorage();

  if(!isDev) {
    distServer = await startDistServer({distPath: getDistPath()});
    protocol.handle(APP_PROTOCOL, handleAppProtocol);
  }

  ipcMain.on('ugram-open-external', (_event, url) => openExternal(url));
  ipcMain.on('ugram-content-protection', (event, enabled) => {
    BrowserWindow.fromWebContents(event.sender)?.setContentProtection(!!enabled);
  });
  registerWindowShellIpc(ipcMain, BrowserWindow);

  const mainWindow = await createMainWindow();

  currentTray?.destroy();
  currentTray = createTrayManager({
    app,
    Tray,
    Menu,
    nativeImage,
    mainWindow,
    multimodal: currentMultimodal,
    prefsPath:  path.join(app.getPath('userData'), 'ugram-desktop-prefs.json'),
    onQuit:     () => app.quit()
  });

  if(isDev && DEV_CONTROL_ENABLED) {
    const {startDevControl} = require('./devControl');
    devControl = await startDevControl({
      isPackaged:      app.isPackaged,
      loadFromDist:    LOAD_FROM_DIST,
      explicitEnabled: DEV_CONTROL_ENABLED,
      metadataPath:    DEV_CONTROL_METADATA_PATH,
      rootDir:         path.resolve(__dirname, '..'),
      getApp:          () => app,
      getWindow:       () => isWindowUsable(currentMainWindow)
        ? currentMainWindow
        : BrowserWindow.getAllWindows()[0],
      getMultimodal:   () => currentMultimodal,
      getBridge:       () => currentShareBridge,
      getTray:         () => currentTray
    });
  }

  app.on('activate', () => {
    if(isWindowUsable(currentMainWindow)) {
      if(currentMainWindow.isMinimized()) {
        currentMainWindow.restore();
      }
      if(!currentMainWindow.isVisible()) {
        currentMainWindow.show();
      }
      currentMainWindow.focus();
      return;
    }
    if(BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});
}

app.on('before-quit', () => {
  currentTray?.markQuitting();
  currentTray?.destroy();
  currentTray = null;
  devControl?.close().catch((error) => console.warn('Failed to stop development control:', error));
  distServer?.close().catch((error) => console.warn('Failed to stop dist server:', error));
});

app.on('window-all-closed', () => {
  if(process.platform !== 'darwin') {
    app.quit();
  }
});
