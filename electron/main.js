const fs              = require('node:fs/promises');
const path            = require('node:path');
const {pathToFileURL} = require('node:url');

const {app, BrowserWindow, ipcMain, net, protocol, shell} = require('electron');
const {
  getMacOSTitlebarDragRegionStyle,
  getMainWindowOptions,
  isMacOS,
  registerWindowShellIpc
} = require('./windowShell');

const APP_PROTOCOL   = 'ugram';
const DEV_SERVER_URL = process.env.ELECTRON_DEV_SERVER_URL || 'http://localhost:8080';
const LOAD_FROM_DIST = process.env.ELECTRON_LOAD_DIST === '1';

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
}

app.whenReady().then(async() => {
  if(!isDev) {
    protocol.handle(APP_PROTOCOL, handleAppProtocol);
  }

  ipcMain.on('ugram-open-external', (_event, url) => openExternal(url));
  ipcMain.on('ugram-content-protection', (event, enabled) => {
    BrowserWindow.fromWebContents(event.sender)?.setContentProtection(!!enabled);
  });
  registerWindowShellIpc(ipcMain, BrowserWindow);

  await createMainWindow();

  app.on('activate', () => {
    if(BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if(process.platform !== 'darwin') {
    app.quit();
  }
});
