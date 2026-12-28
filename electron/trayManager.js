const fs = require('node:fs');
const path = require('node:path');
const {
  EXTERNAL_SERVICE_CONFIG,
  isWindowUsable,
  MULTIMODAL_MODES
} = require('./multimodalConstants');

const DEFAULT_DESKTOP_PREFS = Object.freeze({
  closeToTray: true
});

const DESKTOP_PREFS_FILENAME = 'ugram-desktop-prefs.json';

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
    } catch(error) {}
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
  const defaults = {...DEFAULT_DESKTOP_PREFS};
  if(typeof prefsPath !== 'string' || !prefsPath.trim()) {
    return defaults;
  }

  try {
    if(!fs.existsSync(prefsPath)) {
      return defaults;
    }

    const raw = fs.readFileSync(prefsPath, 'utf8');
    const parsed = JSON.parse(raw);
    if(!parsed || typeof parsed !== 'object') {
      return defaults;
    }

    return {
      closeToTray: typeof parsed.closeToTray === 'boolean'
        ? parsed.closeToTray
        : DEFAULT_DESKTOP_PREFS.closeToTray
    };
  } catch(error) {
    console.warn(`Failed to load desktop preferences (${prefsPath}):`, error?.message || error);
    return defaults;
  }
}

function saveDesktopPrefs(prefsPath, prefs) {
  if(typeof prefsPath !== 'string' || !prefsPath.trim()) {
    return false;
  }

  const tmpPath = `${prefsPath}.tmp.${process.pid}.${Date.now()}`;
  try {
    fs.mkdirSync(path.dirname(prefsPath), {recursive: true});
    const payload = `${JSON.stringify({
      closeToTray: Boolean(prefs?.closeToTray)
    }, null, 2)}\n`;
    fs.writeFileSync(tmpPath, payload, {encoding: 'utf8', mode: 0o600});
    fs.renameSync(tmpPath, prefsPath);
    return true;
  } catch(error) {
    console.warn(`Failed to save desktop preferences (${prefsPath}):`, error?.message || error);
    try {
      if(fs.existsSync(tmpPath)) {
        fs.unlinkSync(tmpPath);
      }
    } catch(cleanupError) {}
    return false;
  }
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
  mainWindow,
  multimodal = null,
  iconPaths = null,
  prefsPath = null,
  onQuit = null,
  getDevControlState = null,
  onToggleDevControl = null,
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
  let isQuitting = false;
  let destroyed = false;
  let activeMode = 'telegram';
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
    const {icon, iconPath} = createTrayIcon(nativeImage, candidateIcons, platform);
    if(icon) {
      try {
        tray = new Tray(icon);
        resolvedIconPath = iconPath;
      } catch(error) {
        console.warn('Failed to initialize system tray:', error?.message || error);
        tray = null;
      }
    }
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

    if(typeof onToggleDevControl === 'function') {
      const devControlState = typeof getDevControlState === 'function' ? getDevControlState() : null;
      const devControlActive = Boolean(devControlState?.enabled);
      template.push({
        label:   devControlActive && devControlState?.port
          ? `Dev Control Mode (127.0.0.1:${devControlState.port})`
          : 'Dev Control Mode',
        type:    'checkbox',
        checked: devControlActive,
        click:   (menuItem) => {
          const nextValue = typeof menuItem?.checked === 'boolean' ? menuItem.checked : !devControlActive;
          Promise.resolve(onToggleDevControl(nextValue))
            .catch((error) => {
              console.warn('Failed to toggle Dev Control Mode from tray:', error);
            })
            .finally(() => syncTray());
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
    if(destroyed || !tray) {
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

  function onWindowVisibilityChange() {
    syncTray();
  }

  if(isWindowUsable(mainWindow) && typeof mainWindow.on === 'function') {
    mainWindow.on('close', onWindowClose);
    mainWindow.on('show', onWindowVisibilityChange);
    mainWindow.on('hide', onWindowVisibilityChange);
  }

  if(tray) {
    tray.on?.('click', toggleWindowVisibility);
    syncTray();
  }

  function getState() {
    const state = {
      available:     Boolean(tray),
      closeToTray,
      isQuitting,
      iconPath:      resolvedIconPath,
      tooltip:       formatTrayTooltip(unreadCounts),
      activeMode,
      unreadCounts:  {...unreadCounts},
      totalUnread:   getTotalUnread(unreadCounts),
      windowVisible: isMainWindowVisible()
    };
    if(typeof getDevControlState === 'function') {
      state.devControl = getDevControlState();
    }
    return state;
  }

  function setCloseToTray(enabled) {
    closeToTray = Boolean(enabled);
    saveDesktopPrefs(resolvedPrefsPath, {closeToTray});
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

    if(isWindowUsable(mainWindow) && typeof mainWindow.removeListener === 'function') {
      mainWindow.removeListener('close', onWindowClose);
      mainWindow.removeListener('show', onWindowVisibilityChange);
      mainWindow.removeListener('hide', onWindowVisibilityChange);
    }

    if(tray) {
      try {
        tray.destroy?.();
      } catch(error) {}
      tray = null;
    }
  }

  return {
    destroy,
    getState,
    markQuitting,
    refresh: syncTray,
    setCloseToTray,
    updateFromMultimodalState
  };
}

module.exports = {
  createTrayManager,
  DEFAULT_DESKTOP_PREFS,
  DESKTOP_PREFS_FILENAME,
  formatTrayTooltip,
  loadDesktopPrefs,
  resolveIconPath,
  saveDesktopPrefs
};
