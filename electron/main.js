process.title = 'ugram';

const fs              = require('node:fs/promises');
const os              = require('node:os');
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
  Notification,
  protocol,
  screen,
  session,
  shell,
  systemPreferences,
  Tray,
  WebContentsView
} = require('electron');
const {createAutostartManager} = require('./autostart');
const {createAutoUpdater} = require('./autoUpdater');
const {createDeepLinkManager, registerDeepLinkProtocols} = require('./deepLink');
const {DESKTOP_PREFS_FILENAME} = require('./desktopPreferences');
const {openExternal} = require('./serviceNavigation');
const {configureDisplayBackend} = require('./displayBackend');
const {hasDevControlFlag, resolveDevControlOptions, startDevControl} = require('./devControl');
const {isPathInside, isWebContentsUsable, isWindowUsable} = require('./multimodalConstants');
const {createAutomationEngine} = require('./automationEngine');
const {configureDefaultSession, createMultimodalShell} = require('./multimodalShell');
const {registerNativeDownloads} = require('./nativeDownloads');
const {createPopoutWindowsManager} = require('./popoutWindows');
const {createProxyManager} = require('./proxyManager');
const {createShareBridge} = require('./shareBridge');
const {createSpellcheckManager} = require('./spellcheck');
const {registerSystemLocaleIpc} = require('./systemLocale');
const {startDistServer} = require('./distServer');
const {createTrayManager, resolveIconPath} = require('./trayManager');
const {createVideoTranscoder} = require('./videoTranscoder');
const {createWindowStateManager, WINDOW_STATE_FILENAME} = require('./windowState');
const {
  APP_TITLE,
  attachPipWindowSupport,
  guardWindowTitle,
  registerPipIpc
} = require('./pipWindow');
const {
  getMacOSTitlebarDragRegionStyle,
  getMainWindowOptions,
  isMacOS,
  parseViewportArg,
  registerWindowShellIpc
} = require('./windowShell');

const APP_PROTOCOL   = 'ugram';
const DEV_SERVER_URL = process.env.ELECTRON_DEV_SERVER_URL || 'http://localhost:8080';
const LOAD_FROM_DIST = process.env.ELECTRON_LOAD_DIST === '1';

const ALLOW_MULTI_INSTANCE = process.env.UGRAM_ALLOW_MULTI_INSTANCE === '1' ||
  process.env.UGRAM_E2E === '1';

const hasSingleInstanceLock = ALLOW_MULTI_INSTANCE || app.requestSingleInstanceLock();
if(!hasSingleInstanceLock) {
  app.quit();
}

const userDataDir = path.join(app.getPath('appData'), 'ugram');
app.setPath('userData', userDataDir);
app.setName('Ugram');
app.commandLine.appendSwitch('class', 'ugram');
app.commandLine.appendSwitch('disk-cache-size', String(128 * 1024 ** 2));
app.commandLine.appendSwitch('media-cache-size', String(32 * 1024 ** 2));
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

const initialViewport = parseViewportArg(process.argv);

const isDev = !app.isPackaged && !LOAD_FROM_DIST;
const initialDevControl = resolveDevControlOptions({
  argv:         process.argv,
  env:          process.env,
  isPackaged:   app.isPackaged,
  loadFromDist: LOAD_FROM_DIST,
  userDataDir,
  rootDir:      path.resolve(__dirname, '..')
});

let currentMainWindow = null;
let currentMultimodal = null;
let currentShareBridge = null;
let currentAutomationEngine = null;
let currentTray = null;
let currentWindowState = null;
let currentAutostart = null;
let currentAutoUpdater = null;
let currentNativeDownloads = null;
let currentSpellcheck = null;
let currentSystemLocale = null;
let currentProxyManager = null;
let currentPopoutWindows = null;
let currentVideoTranscoder = null;
let currentWindowIconPath = null;
let devControl = null;
let devControlTransition = null;
let distServer = null;

function getActiveMainWindow() {
  return isWindowUsable(currentMainWindow)
    ? currentMainWindow
    : BrowserWindow.getAllWindows().find((win) => isWindowUsable(win)) || null;
}

function focusWindowInstance(targetWindow) {
  if(!isWindowUsable(targetWindow)) {
    return false;
  }

  if(targetWindow.isMinimized()) {
    targetWindow.restore();
  }
  if(!targetWindow.isVisible()) {
    targetWindow.show();
  }
  targetWindow.focus();
  return true;
}

const deepLinkManager = createDeepLinkManager({
  getWindow:     getActiveMainWindow,
  getMultimodal: () => currentMultimodal,
  focusWindow:   () => focusWindowInstance(getActiveMainWindow())
});

deepLinkManager.handleArgv(process.argv);

app.on('open-url', (event, url) => {
  event.preventDefault();
  deepLinkManager.handleUrl(url);

  if(app.isReady() && !getActiveMainWindow()) {
    void createMainWindow();
  }
});

function getDevControlState() {
  return {
    enabled:      Boolean(devControl),
    host:         devControl?.host || null,
    port:         devControl?.port || null,
    path:         devControl?.path || null,
    transport:    devControl?.transport || null,
    metadataPath: devControl?.metadataPath || initialDevControl.metadataPath
  };
}

async function setDevControlEnabled(enabled) {
  const run = async() => {
    if(enabled) {
      if(devControl) {
        return getDevControlState();
      }
      devControl = await startDevControl({
        isPackaged:      app.isPackaged,
        loadFromDist:    LOAD_FROM_DIST,
        explicitEnabled: true,
        allowPackaged:   true,
        metadataPath:    initialDevControl.metadataPath,
        rootDir:         path.resolve(__dirname, '..'),
        screenshotsDir:  isDev ? null : path.join(os.tmpdir(), 'ugram-screenshots'),
        getApp:          () => app,
        getWindow:       () => isWindowUsable(currentMainWindow)
          ? currentMainWindow
          : BrowserWindow.getAllWindows()[0],
        getMultimodal:   () => currentMultimodal,
        getBridge:       () => currentShareBridge,
        getAutomation:   () => currentAutomationEngine,
        getTray:         () => currentTray
      });
      if(devControl) {
        console.info(`[ugram] Dev Control Mode enabled (${devControl.transport}): http://${devControl.host}:${devControl.port}${devControl.path} (metadata: ${devControl.metadataPath})`);
      }
      currentTray?.refresh?.();
      return getDevControlState();
    }

    if(devControl) {
      const activeControl = devControl;
      devControl = null;
      await activeControl.close();
      console.info('[ugram] Dev Control Mode disabled');
      currentTray?.refresh?.();
    }
    return getDevControlState();
  };

  devControlTransition = (devControlTransition || Promise.resolve()).then(run, run);
  return await devControlTransition;
}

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

function routeOrOpenExternal(url) {
  if(isAllowedAppNavigation(url) && currentPopoutWindows?.openAppWindow({url})?.ok) {
    return;
  }
  if(currentMultimodal && typeof currentMultimodal.routeCrossLink === 'function') {
    void currentMultimodal.routeCrossLink(url).then((handled) => {
      if(!handled) {
        openExternal(url);
      }
    }).catch(() => {
      openExternal(url);
    });
    return;
  }
  openExternal(url);
}

function resolveWindowIconPath() {
  if(process.platform !== 'linux') {
    return null;
  }
  const appPath = app.getAppPath();
  return resolveIconPath([
    path.join(appPath, 'dist/assets/img/android-chrome-192x192.png'),
    path.join(appPath, 'dist/assets/img/favicon-32x32.png'),
    path.join(appPath, 'public/assets/img/android-chrome-192x192.png'),
    path.join(appPath, 'public/assets/img/favicon-32x32.png')
  ]);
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

function attachWindowServices(mainWindow, {telegramUrl, shellUrl = null, iconPath = null} = {}) {
  currentAutomationEngine?.destroy();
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
    iconPath,
    telegramUrl,
    shellUrl,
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

  const automationEngine = createAutomationEngine({
    storePath:   path.join(app.getPath('userData'), 'ugram-automations.json'),
    mainWindow,
    multimodal,
    shareBridge,
    ipcMain,
    clipboard,
    Notification
  });

  multimodal.setShareHandler((payload) => shareBridge.share(payload));

  currentMainWindow = mainWindow;
  currentMultimodal = multimodal;
  currentShareBridge = shareBridge;
  currentAutomationEngine = automationEngine;
  deepLinkManager.attachToMultimodal(multimodal);

  mainWindow.once('closed', () => {
    if(currentAutomationEngine === automationEngine) {
      automationEngine.destroy();
      currentAutomationEngine = null;
    }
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

function applyViewportToWindow(targetWindow, viewport) {
  if(!viewport || !isWindowUsable(targetWindow)) {
    return;
  }
  if(targetWindow.isMaximized?.()) {
    targetWindow.unmaximize();
  }
  targetWindow.setMinimumSize?.(viewport.minWidth, viewport.minHeight);
  targetWindow.setSize?.(viewport.width, viewport.height);
}

async function createMainWindow(viewportOverride = initialViewport) {
  const origin = getAppOrigin();
  const telegramUrl = isDev ? DEV_SERVER_URL : `${origin}/index.html`;
  const shellUrl = isDev
    ? new URL('/shell.html', DEV_SERVER_URL).toString()
    : `${origin}/shell.html`;

  if(isDev) {
    await waitForDevServer(shellUrl);
  }

  currentWindowState?.destroy();
  const windowStateManager = createWindowStateManager({
    statePath: path.join(app.getPath('userData'), WINDOW_STATE_FILENAME),
    screen
  });
  currentWindowState = windowStateManager;

  const windowOptions = getMainWindowOptions({
    platform:    process.platform,
    preloadPath: path.join(__dirname, 'preload.js'),
    devTools:    isDev || initialDevControl.enabled,
    windowState: windowStateManager.getState(),
    viewport:    viewportOverride
  });

  const windowIconPath = currentWindowIconPath || resolveWindowIconPath();
  currentWindowIconPath = windowIconPath;
  if(windowIconPath) {
    windowOptions.icon = windowIconPath;
  }

  const mainWindow = new BrowserWindow(windowOptions);
  mainWindow.setTitle?.(APP_TITLE);
  guardWindowTitle(mainWindow);
  if(!viewportOverride) {
    windowStateManager.manage(mainWindow);
  }
  mainWindow.once('closed', () => {
    if(currentWindowState === windowStateManager) {
      windowStateManager.destroy();
      currentWindowState = null;
    }
  });

  installMacOSTitlebarDragRegion(mainWindow);
  attachWindowServices(mainWindow, {telegramUrl, shellUrl, iconPath: windowIconPath});

  const lockShellZoom = () => {
    mainWindow.webContents.setZoomLevel?.(0);
    mainWindow.webContents.setZoomFactor?.(1);
    mainWindow.webContents.setVisualZoomLevelLimits?.(1, 1)?.catch?.(() => {});
  };
  lockShellZoom();
  mainWindow.webContents.on('did-finish-load', lockShellZoom);

  mainWindow.once('ready-to-show', () => showWindow(mainWindow));
  mainWindow.webContents.on('did-fail-load', (_event, code, description, url) => {
    console.error(`Failed to load ${url}: ${description} (${code})`);
    showWindow(mainWindow);
  });

  attachPipWindowSupport({
    webContents:  mainWindow.webContents,
    isDev,
    iconPath:     windowIconPath,
    openExternal: routeOrOpenExternal
  });

  mainWindow.webContents.on('will-navigate', (event, url) => {
    if(isAllowedAppNavigation(url)) {
      return;
    }

    event.preventDefault();
    routeOrOpenExternal(url);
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

app.on('second-instance', (_event, argv) => {
  if(hasDevControlFlag(argv) && !devControl) {
    void setDevControlEnabled(true).catch((error) => {
      console.warn('Failed to enable Dev Control Mode from second instance:', error);
    });
  }

  const requestedViewport = parseViewportArg(argv);
  const deepLinkUrl = deepLinkManager.handleArgv(argv);
  const noFocus = !deepLinkUrl && Array.isArray(argv) && argv.includes('--no-focus');
  const targetWindow = getActiveMainWindow();

  if(!targetWindow) {
    if(app.isReady()) {
      void createMainWindow(requestedViewport || initialViewport);
    }
    return;
  }

  if(requestedViewport) {
    applyViewportToWindow(targetWindow, requestedViewport);
  }

  if(noFocus) {
    return;
  }

  focusWindowInstance(targetWindow);
});

if(hasSingleInstanceLock) {
app.whenReady().then(async() => {
  await clearDevOriginStorage();
  require('./mediaCache')(isAllowedAppNavigation, () => currentMultimodal.getState().views);
  registerDeepLinkProtocols(app);

  if(!isDev) {
    distServer = await startDistServer({distPath: getDistPath()});
    protocol.handle(APP_PROTOCOL, handleAppProtocol);
  }

  configureDefaultSession(session.defaultSession, {
    isAllowedOrigin: isAllowedAppNavigation,
    desktopCapturer
  });

  currentWindowIconPath = resolveWindowIconPath();

  currentNativeDownloads?.destroy();
  currentNativeDownloads = registerNativeDownloads({
    ipcMain,
    session,
    dialog,
    shell,
    app,
    onEvent: (channel, payload, sourceWebContents = null) => {
      const sent = new Set();
      if(sourceWebContents) {
        sent.add(sourceWebContents);
      }
      const sendOnce = (wc) => {
        if(!isWebContentsUsable(wc) || sent.has(wc)) {
          return;
        }
        sent.add(wc);
        try {
          wc.send(channel, payload);
        } catch(_error) {}
      };
      if(isWindowUsable(currentMainWindow)) {
        sendOnce(currentMainWindow.webContents);
      }
      try {
        sendOnce(currentMultimodal?.getWebContents?.('telegram', {createIfMissing: false}));
      } catch(_error) {}
    }
  });

  currentSystemLocale?.destroy();
  currentSystemLocale = registerSystemLocaleIpc({
    ipcMain,
    app,
    systemPreferences
  });

  currentSpellcheck?.destroy();
  currentSpellcheck = createSpellcheckManager({
    session,
    ipcMain,
    userDataDir: app.getPath('userData'),
    app
  });

  currentProxyManager?.destroy();
  currentProxyManager = createProxyManager({
    session,
    ipcMain,
    userDataDir: app.getPath('userData'),
    app
  });
  await currentProxyManager.initialApplyPromise;

  app.on('session-created', (createdSession) => {
    currentSpellcheck?.attachSession?.(createdSession);
    void currentProxyManager?.attachSession?.(createdSession);
  });

  currentPopoutWindows?.destroy();
  currentPopoutWindows = createPopoutWindowsManager({
    BrowserWindow,
    ipcMain,
    getAppUrl:    () => (isDev ? DEV_SERVER_URL : `${getAppOrigin()}/index.html`),
    preloadPath:  path.join(__dirname, 'preload.js'),
    isDev,
    iconPath:     currentWindowIconPath,
    session:      session.defaultSession,
    openExternal: routeOrOpenExternal
  });

  currentVideoTranscoder?.destroy();
  currentVideoTranscoder = createVideoTranscoder({ipcMain});

  currentAutoUpdater?.destroy();
  currentAutoUpdater = createAutoUpdater({
    ipcMain,
    app,
    net,
    distPath:     getDistPath(),
    openExternal: routeOrOpenExternal
  });

  ipcMain.on('ugram-open-external', (_event, url) => {
    routeOrOpenExternal(url);
  });
  ipcMain.on('ugram-content-protection', (event, enabled) => {
    BrowserWindow.fromWebContents(event.sender)?.setContentProtection(!!enabled);
  });
  registerWindowShellIpc(ipcMain, BrowserWindow);
  registerPipIpc(ipcMain, () => isWindowUsable(currentMainWindow)
    ? currentMainWindow
    : BrowserWindow.getAllWindows()[0]);

  const mainWindow = await createMainWindow();

  currentAutostart = createAutostartManager({
    app,
    platform: process.platform
  });

  currentTray?.destroy();
  currentTray = createTrayManager({
    app,
    Tray,
    Menu,
    nativeImage,
    ipcMain,
    mainWindow,
    multimodal: currentMultimodal,
    autostart:  currentAutostart,
    prefsPath:  path.join(app.getPath('userData'), DESKTOP_PREFS_FILENAME),
    onQuit:     () => app.quit()
  });

  if(initialDevControl.enabled) {
    await setDevControlEnabled(true);
  }

  app.on('activate', () => {
    if(focusWindowInstance(currentMainWindow)) {
      return;
    }
    if(BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});
}

app.on('before-quit', () => {
  currentVideoTranscoder?.destroy();
  currentVideoTranscoder = null;
  currentAutoUpdater?.destroy();
  currentAutoUpdater = null;
  currentPopoutWindows?.destroy();
  currentPopoutWindows = null;
  currentNativeDownloads?.destroy();
  currentNativeDownloads = null;
  currentSystemLocale?.destroy();
  currentSystemLocale = registerSystemLocaleIpc({
    ipcMain,
    app,
    systemPreferences
  });

  currentSpellcheck?.destroy();
  currentSpellcheck = null;
  currentProxyManager?.destroy();
  currentProxyManager = null;
  currentWindowState?.flush();
  currentWindowState?.destroy();
  currentWindowState = null;
  deepLinkManager.destroy();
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
