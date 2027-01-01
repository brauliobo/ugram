const fs = require('node:fs');
const path = require('node:path');
const {
  EXTERNAL_SERVICE_CONFIG,
  isWindowUsable,
  MULTIMODAL_MODES
} = require('./multimodalConstants');

const DEFAULT_DESKTOP_PREFS = Object.freeze({
  closeToTray:    true,
  minimizeToTray: false
});

const {DESKTOP_PREFS_FILENAME, readDesktopPreferences, updateDesktopPreferences} = require('./desktopPreferences');

const DESKTOP_PREFS_CHANNELS = Object.freeze({
  get: 'ugram-desktop-get-prefs',
  set: 'ugram-desktop-set-prefs'
});

function formatBadgeText(count) {
  const normalized = Math.max(0, Math.floor(Number(count) || 0));
  if(normalized <= 0) {
    return '';
  }
  return normalized > 99 ? '99+' : String(normalized);
}

function getModeTitle(mode) {
  if(mode === 'telegram') {
    return 'Telegram';
  }
  return EXTERNAL_SERVICE_CONFIG[mode]?.title || mode;
}

function getDefaultIconPaths(app) {
  const appPath = typeof app?.getAppPath === 'function'
    ? app.getAppPath()
    : path.resolve(__dirname, '..');

  return [
    path.join(appPath, 'dist/assets/img/favicon-32x32.png'),
    path.join(appPath, 'dist/assets/img/android-chrome-192x192.png'),
    path.join(appPath, 'public/assets/img/favicon-32x32.png'),
    path.join(appPath, 'public/assets/img/android-chrome-192x192.png')
  ];
}

function resolveIconPath(candidates) {
  if(!Array.isArray(candidates)) {
    return null;
  }

  for(const candidate of candidates) {
    if(typeof candidate !== 'string' || !candidate.trim()) {
      continue;
    }
    try {
      if(fs.existsSync(candidate)) {
        return candidate;
      }
    } catch(_error) {}
  }

  return null;
}

function createTrayIcon(nativeImage, candidates, platform = process.platform) {
  if(!nativeImage || typeof nativeImage.createFromPath !== 'function') {
    return {icon: null, iconPath: null};
  }

  const size = platform === 'darwin' ? 16 : 22;

  for(const candidate of candidates) {
    if(typeof candidate !== 'string' || !candidate.trim()) {
      continue;
    }

    try {
      if(!fs.existsSync(candidate)) {
        continue;
      }

      const raw = nativeImage.createFromPath(candidate);
      if(!raw || (typeof raw.isEmpty === 'function' && raw.isEmpty())) {
        continue;
      }

      const icon = typeof raw.resize === 'function'
        ? raw.resize({width: size, height: size})
        : raw;

      return {icon, iconPath: candidate};
    } catch(error) {
      console.warn(`Failed to load tray icon (${candidate}):`, error?.message || error);
    }
  }

  return {icon: null, iconPath: null};
}

function loadDesktopPrefs(prefsPath) {
  const {closeToTray, minimizeToTray} = readDesktopPreferences(prefsPath);
  return {
    closeToTray:    typeof closeToTray === 'boolean' ? closeToTray : DEFAULT_DESKTOP_PREFS.closeToTray,
    minimizeToTray: typeof minimizeToTray === 'boolean' ? minimizeToTray : DEFAULT_DESKTOP_PREFS.minimizeToTray
  };
}

function createInitialUnreadCounts() {
  const counts = {};
  for(const mode of MULTIMODAL_MODES) {
    counts[mode] = 0;
  }
  return counts;
}

function getTotalUnread(unreadCounts) {
  let total = 0;
  for(const mode of MULTIMODAL_MODES) {
    total += Math.max(0, Number(unreadCounts?.[mode]) || 0);
  }
  return total;
}

function formatTrayTooltip(unreadCounts) {
  const parts = [];
  let total = 0;

  for(const mode of MULTIMODAL_MODES) {
    const count = Math.max(0, Number(unreadCounts?.[mode]) || 0);
    if(count > 0) {
      total += count;
      parts.push(`${getModeTitle(mode)}: ${count}`);
    }
  }

  if(total === 0) {
    return 'Ugram';
  }

  return `Ugram — ${total} unread (${parts.join(', ')})`;
}

function createTrayManager({
  app,
  Tray,
  Menu,
  nativeImage,
  ipcMain = null,
  mainWindow,
  multimodal = null,
  autostart = null,
  iconPaths = null,
  prefsPath = null,
  onQuit = null,
  platform = process.platform
} = {}) {
  const resolvedPrefsPath = prefsPath || (
    typeof app?.getPath === 'function'
      ? path.join(app.getPath('userData'), DESKTOP_PREFS_FILENAME)
      : null
  );
  const candidateIcons = Array.isArray(iconPaths) && iconPaths.length > 0
    ? iconPaths
    : getDefaultIconPaths(app);

  const prefs = loadDesktopPrefs(resolvedPrefsPath);
  let closeToTray = prefs.closeToTray;
  let minimizeToTray = prefs.minimizeToTray;
  let isQuitting = false;
  let destroyed = false;
  let activeMode = 'telegram';
  let lastBadgeCount = null;
  const unreadCounts = createInitialUnreadCounts();

  const initialMultimodalState = typeof multimodal?.getState === 'function'
    ? multimodal.getState()
    : null;
  if(initialMultimodalState && typeof initialMultimodalState === 'object') {
    if(typeof initialMultimodalState.activeMode === 'string') {
      activeMode = initialMultimodalState.activeMode;
    }
    if(initialMultimodalState.views && typeof initialMultimodalState.views === 'object') {
      for(const mode of MULTIMODAL_MODES) {
        unreadCounts[mode] = Math.max(0, Number(initialMultimodalState.views[mode]?.unreadCount) || 0);
      }
    }
  }

  let tray = null;
  let resolvedIconPath = null;

  if(typeof Tray === 'function') {
    const loaded = createTrayIcon(nativeImage, candidateIcons, platform);
    if(loaded.icon) {
      try {
        tray = new Tray(loaded.icon);
        resolvedIconPath = loaded.iconPath;
      } catch(error) {
        console.warn('Failed to initialize system tray:', error?.message || error);
        tray = null;
      }
    }
  }

  function getStartOnLogin() {
    if(autostart && typeof autostart.isEnabled === 'function') {
      return Boolean(autostart.isEnabled());
    }
    return false;
  }

  function isMainWindowVisible() {
    return isWindowUsable(mainWindow) && !!mainWindow.isVisible?.();
  }

  function showAndFocusWindow() {
    if(!isWindowUsable(mainWindow)) {
      return;
    }

    if(mainWindow.isMinimized?.()) {
      mainWindow.restore?.();
    }
    if(!mainWindow.isVisible?.()) {
      mainWindow.show?.();
    }
    mainWindow.focus?.();
    syncTray();
  }

  function hideWindow() {
    if(!isWindowUsable(mainWindow)) {
      return;
    }

    mainWindow.hide?.();
    syncTray();
  }

  function toggleWindowVisibility() {
    if(!isWindowUsable(mainWindow)) {
      return;
    }

    if(mainWindow.isVisible?.() && mainWindow.isFocused?.() && !mainWindow.isMinimized?.()) {
      hideWindow();
      return;
    }

    showAndFocusWindow();
  }

  function syncAppBadge() {
    const totalUnread = getTotalUnread(unreadCounts);

    if(totalUnread !== lastBadgeCount) {
      lastBadgeCount = totalUnread;
      try {
        app?.setBadgeCount?.(totalUnread);
      } catch(_error) {}
    }
  }

  function buildMenuTemplate() {
    const visible = isMainWindowVisible();
    const template = [
      {
        label: visible ? 'Hide Ugram' : 'Show Ugram',
        click: () => {
          if(isMainWindowVisible()) {
            hideWindow();
          } else {
            showAndFocusWindow();
          }
        }
      },
      {type: 'separator'}
    ];

    for(const mode of MULTIMODAL_MODES) {
      const count = unreadCounts[mode] || 0;
      const baseTitle = getModeTitle(mode);
      template.push({
        label:   count > 0 ? `${baseTitle} (${count})` : baseTitle,
        type:    'radio',
        checked: activeMode === mode,
        click:   () => {
          showAndFocusWindow();
          if(multimodal && typeof multimodal.switchMode === 'function') {
            Promise.resolve(multimodal.switchMode(mode)).catch((error) => {
              console.warn(`Failed to switch mode from tray (${mode}):`, error);
            });
          }
        }
      });
    }

    template.push(
      {type: 'separator'},
      {
        label:   'Close to Tray',
        type:    'checkbox',
        checked: closeToTray,
        click:   (menuItem) => {
          const nextValue = typeof menuItem?.checked === 'boolean' ? menuItem.checked : !closeToTray;
          setCloseToTray(nextValue);
        }
      }
    );

    if(autostart || ipcMain || minimizeToTray) {
      template.push({
        label:   'Minimize to Tray',
        type:    'checkbox',
        checked: minimizeToTray,
        click:   (menuItem) => {
          const nextValue = typeof menuItem?.checked === 'boolean' ? menuItem.checked : !minimizeToTray;
          setMinimizeToTray(nextValue);
        }
      });
    }

    if(autostart) {
      template.push({
        label:   'Start on Login',
        type:    'checkbox',
        checked: getStartOnLogin(),
        click:   (menuItem) => {
          const nextValue = typeof menuItem?.checked === 'boolean' ? menuItem.checked : !getStartOnLogin();
          setStartOnLogin(nextValue);
        }
      });
    }

    template.push({
      label: 'Quit Ugram',
      click: () => {
        markQuitting();
        if(typeof onQuit === 'function') {
          onQuit();
        } else {
          app?.quit?.();
        }
      }
    });

    return template;
  }

  function syncTray() {
    if(destroyed) {
      return;
    }

    syncAppBadge();

    if(!tray) {
      return;
    }

    tray.setToolTip?.(formatTrayTooltip(unreadCounts));
    if(Menu && typeof Menu.buildFromTemplate === 'function') {
      const menu = Menu.buildFromTemplate(buildMenuTemplate());
      tray.setContextMenu?.(menu);
    }
  }

  function onWindowClose(event) {
    if(isQuitting || !closeToTray || !tray) {
      return;
    }

    event?.preventDefault?.();
    hideWindow();
  }

  function onWindowMinimize(event) {
    if(isQuitting || !minimizeToTray || !tray) {
      return;
    }

    event?.preventDefault?.();
    hideWindow();
  }

  function onWindowVisibilityChange() {
    syncTray();
  }

  if(isWindowUsable(mainWindow) && typeof mainWindow.on === 'function') {
    mainWindow.on('close', onWindowClose);
    mainWindow.on('minimize', onWindowMinimize);
    mainWindow.on('show', onWindowVisibilityChange);
    mainWindow.on('hide', onWindowVisibilityChange);
  }

  function getDesktopPrefs() {
    return {
      closeToTray,
      minimizeToTray,
      startOnLogin: getStartOnLogin()
    };
  }

  function persistCurrentPrefs() {
    updateDesktopPreferences(resolvedPrefsPath, {
      closeToTray,
      minimizeToTray
    });
  }

  function setDesktopPrefs(patch = {}) {
    if(patch && typeof patch === 'object') {
      let prefsChanged = false;

      if(typeof patch.closeToTray === 'boolean') {
        closeToTray = patch.closeToTray;
        prefsChanged = true;
      }
      if(typeof patch.minimizeToTray === 'boolean') {
        minimizeToTray = patch.minimizeToTray;
        prefsChanged = true;
      }
      if(prefsChanged) {
        persistCurrentPrefs();
      }
      if(typeof patch.startOnLogin === 'boolean' && autostart && typeof autostart.setEnabled === 'function') {
        autostart.setEnabled(patch.startOnLogin);
      }
    }

    syncTray();
    return getDesktopPrefs();
  }

  let ipcRegistered = false;
  if(ipcMain && typeof ipcMain.handle === 'function') {
    ipcMain.removeHandler?.(DESKTOP_PREFS_CHANNELS.get);
    ipcMain.removeHandler?.(DESKTOP_PREFS_CHANNELS.set);
    ipcMain.handle(DESKTOP_PREFS_CHANNELS.get, () => getDesktopPrefs());
    ipcMain.handle(DESKTOP_PREFS_CHANNELS.set, (_event, patch) => setDesktopPrefs(patch));
    ipcRegistered = true;
  }

  if(tray) {
    tray.on?.('click', toggleWindowVisibility);
    syncTray();
  } else {
    syncAppBadge();
  }

  function getState() {
    const totalUnread = getTotalUnread(unreadCounts);
    return {
      available:      Boolean(tray),
      closeToTray,
      minimizeToTray,
      startOnLogin:   getStartOnLogin(),
      isQuitting,
      iconPath:       resolvedIconPath,
      tooltip:        formatTrayTooltip(unreadCounts),
      activeMode,
      unreadCounts:   {...unreadCounts},
      totalUnread,
      badgeText:      formatBadgeText(totalUnread),
      windowVisible:  isMainWindowVisible()
    };
  }

  function setCloseToTray(enabled) {
    closeToTray = Boolean(enabled);
    persistCurrentPrefs();
    syncTray();
    return getState();
  }

  function setMinimizeToTray(enabled) {
    minimizeToTray = Boolean(enabled);
    persistCurrentPrefs();
    syncTray();
    return getState();
  }

  function setStartOnLogin(enabled) {
    if(autostart && typeof autostart.setEnabled === 'function') {
      autostart.setEnabled(Boolean(enabled));
    }
    syncTray();
    return getState();
  }

  function updateFromMultimodalState(state) {
    if(destroyed || !state || typeof state !== 'object') {
      return;
    }

    if(typeof state.activeMode === 'string') {
      activeMode = state.activeMode;
    }

    if(state.views && typeof state.views === 'object') {
      for(const mode of MULTIMODAL_MODES) {
        if(state.views[mode]) {
          unreadCounts[mode] = Math.max(0, Number(state.views[mode].unreadCount) || 0);
        }
      }
    }

    syncTray();
  }

  function markQuitting() {
    isQuitting = true;
  }

  function destroy() {
    if(destroyed) {
      return;
    }
    destroyed = true;

    if(ipcRegistered && ipcMain && typeof ipcMain.removeHandler === 'function') {
      ipcMain.removeHandler(DESKTOP_PREFS_CHANNELS.get);
      ipcMain.removeHandler(DESKTOP_PREFS_CHANNELS.set);
      ipcRegistered = false;
    }

    if(isWindowUsable(mainWindow) && typeof mainWindow.removeListener === 'function') {
      mainWindow.removeListener('close', onWindowClose);
      mainWindow.removeListener('minimize', onWindowMinimize);
      mainWindow.removeListener('show', onWindowVisibilityChange);
      mainWindow.removeListener('hide', onWindowVisibilityChange);
    }

    if(tray) {
      try {
        tray.destroy?.();
      } catch(_error) {}
      tray = null;
    }
  }

  return {
    destroy,
    getDesktopPrefs,
    getState,
    markQuitting,
    refresh: syncTray,
    setCloseToTray,
    setDesktopPrefs,
    setMinimizeToTray,
    setStartOnLogin,
    updateFromMultimodalState
  };
}

module.exports = {
  createTrayManager,
  DEFAULT_DESKTOP_PREFS,
  DESKTOP_PREFS_FILENAME,
  loadDesktopPrefs,
  resolveIconPath
};
