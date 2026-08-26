const fs              = require('node:fs/promises');
const path            = require('node:path');
const {pathToFileURL} = require('node:url');

const {app, BrowserWindow, ipcMain, net, protocol, session, shell} = require('electron');
const {startDevControl} = require('./devControl');
const {configureDisplayBackend} = require('./displayBackend');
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

configureDisplayBackend(app.commandLine);

protocol.registerSchemesAsPrivileged([{
  scheme:     APP_PROTOCOL,
  privileges: {
    standard:        true,
    secure:          true,
    supportFetchAPI: true,
    corsEnabled:     true
  }
}]);

const isDev = !app.isPackaged && !LOAD_FROM_DIST;

function getDistPath() {
  return path.join(app.getAppPath(), 'dist');
}

function isSafeFilePath(filePath, rootPath) {
  const relativePath = path.relative(rootPath, filePath);

  return relativePath === '' || (!relativePath.startsWith('..') && !path.isAbsolute(relativePath));
}

function canOpenExternally(url) {
  return ['https:', 'http:', 'mailto:', 'tg:'].includes(url.protocol);
}

function openExternal(urlString) {
  try {
    const url = new URL(urlString);

    if(canOpenExternally(url)) {
      shell.openExternal(url.toString());
    }
  } catch(error) {
    console.warn('Blocked invalid external URL:', urlString);
  }
}

function isAllowedAppNavigation(urlString) {
  try {
    const url = new URL(urlString);

    if(isDev) {
      return url.origin === new URL(DEV_SERVER_URL).origin;
    }

    return url.protocol === `${APP_PROTOCOL}:`;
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

    if(!isSafeFilePath(filePath, distPath)) {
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
  if(!mainWindow.isDestroyed() && !mainWindow.isVisible()) {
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

async function createMainWindow() {
  const mainWindow = new BrowserWindow(getMainWindowOptions({
    platform:    process.platform,
    preloadPath: path.join(__dirname, 'preload.js'),
    devTools:    isDev
  }));

  installMacOSTitlebarDragRegion(mainWindow);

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

  const url = isDev ? DEV_SERVER_URL : `${APP_PROTOCOL}://app/index.html`;

  if(isDev) {
    await waitForDevServer(url);
  }

  await mainWindow.loadURL(url);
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
    origin: new URL(DEV_SERVER_URL).origin,
    storages: ['serviceworkers', 'cachestorage']
  });
}

let devControl;

app.whenReady().then(async() => {
  await clearDevOriginStorage();

  if(!isDev) {
    protocol.handle(APP_PROTOCOL, handleAppProtocol);
  }

  ipcMain.on('ugram-open-external', (_event, url) => openExternal(url));
  ipcMain.on('ugram-content-protection', (event, enabled) => {
    BrowserWindow.fromWebContents(event.sender)?.setContentProtection(!!enabled);
  });
  registerWindowShellIpc(ipcMain, BrowserWindow);

  const mainWindow = await createMainWindow();

  devControl = await startDevControl({
    isPackaged:      app.isPackaged,
    loadFromDist:    LOAD_FROM_DIST,
    explicitEnabled: DEV_CONTROL_ENABLED,
    metadataPath:    DEV_CONTROL_METADATA_PATH,
    getWindow:       () => mainWindow.isDestroyed() ? BrowserWindow.getAllWindows()[0] : mainWindow
  });

  app.on('activate', () => {
    if(BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});

app.on('before-quit', () => {
  devControl?.close().catch((error) => console.warn('Failed to stop development control:', error));
});

app.on('window-all-closed', () => {
  if(process.platform !== 'darwin') {
    app.quit();
  }
});
