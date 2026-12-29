const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const {
  EXTERNAL_SERVICE_CONFIG,
  isWindowUsable,
  MULTIMODAL_MODES
} = require('./multimodalConstants');

const DEFAULT_DESKTOP_PREFS = Object.freeze({
  closeToTray:    true,
  minimizeToTray: false
});

const DESKTOP_PREFS_FILENAME = 'ugram-desktop-prefs.json';

const DESKTOP_PREFS_CHANNELS = Object.freeze({
  get: 'ugram-desktop-get-prefs',
  set: 'ugram-desktop-set-prefs'
});

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const BADGE_CANVAS_SIZE = 32;
const MAX_BADGE_CACHE_ENTRIES = 32;

const BADGE_GLYPHS_3X5 = Object.freeze({
  '0': ['111', '101', '101', '101', '111'],
  '1': ['010', '110', '010', '010', '111'],
  '2': ['111', '001', '111', '100', '111'],
  '3': ['111', '001', '111', '001', '111'],
  '4': ['101', '101', '111', '001', '001'],
  '5': ['111', '100', '111', '001', '111'],
  '6': ['111', '100', '111', '101', '111'],
  '7': ['111', '001', '010', '010', '010'],
  '8': ['111', '101', '111', '101', '111'],
  '9': ['111', '101', '111', '001', '111'],
  '+': ['000', '010', '111', '010', '000']
});

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for(let n = 0; n < 256; ++n) {
    let c = n;
    for(let k = 0; k < 8; ++k) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function computeCrc32(buffer) {
  let crc = 0xffffffff;
  for(let i = 0; i < buffer.length; ++i) {
    crc = CRC32_TABLE[(crc ^ buffer[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makePngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(computeCrc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodeRgbaToPng(rgba, width, height) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // 8-bit depth
  ihdr[9] = 6; // RGBA color type
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for(let y = 0; y < height; ++y) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0; // filter type None
    const srcStart = y * stride;
    raw.set(rgba.subarray(srcStart, srcStart + stride), rowStart + 1);
  }

  const compressed = zlib.deflateSync(raw, {level: 6});
  return Buffer.concat([
    PNG_SIGNATURE,
    makePngChunk('IHDR', ihdr),
    makePngChunk('IDAT', compressed),
    makePngChunk('IEND', Buffer.alloc(0))
  ]);
}

function blendPixel(rgba, width, x, y, r, g, b, alpha) {
  if(alpha <= 0 || x < 0 || y < 0 || x >= width || y >= width) {
    return;
  }

  const idx = (y * width + x) * 4;
  const srcA = Math.min(1, Math.max(0, alpha));
  const dstA = rgba[idx + 3] / 255;
  const outA = srcA + dstA * (1 - srcA);

  if(outA <= 0) {
    return;
  }

  rgba[idx] = Math.round((r * srcA + rgba[idx] * dstA * (1 - srcA)) / outA);
  rgba[idx + 1] = Math.round((g * srcA + rgba[idx + 1] * dstA * (1 - srcA)) / outA);
  rgba[idx + 2] = Math.round((b * srcA + rgba[idx + 2] * dstA * (1 - srcA)) / outA);
  rgba[idx + 3] = Math.round(outA * 255);
}

function drawDefaultBaseCircle(rgba, size) {
  const center = size / 2;
  const radius = size * 0.44;
  for(let y = 0; y < size; ++y) {
    for(let x = 0; x < size; ++x) {
      const dist = Math.hypot((x + 0.5) - center, (y + 0.5) - center);
      if(dist <= radius + 0.75) {
        const cov = Math.min(1, Math.max(0, radius + 0.5 - dist));
        blendPixel(rgba, size, x, y, 42, 171, 238, cov);
      }
    }
  }
}

function extractBaseRgbaBuffer(rawIcon, baseIcon, size) {
  const rgba = new Uint8Array(size * size * 4);
  const source = rawIcon && typeof rawIcon.toBitmap === 'function'
    ? (typeof rawIcon.resize === 'function' ? rawIcon.resize({width: size, height: size}) : rawIcon)
    : (baseIcon && typeof baseIcon.toBitmap === 'function' ? baseIcon : null);

  if(source && typeof source.toBitmap === 'function') {
    try {
      const bitmap = source.toBitmap();
      const dims = typeof source.getSize === 'function' ? source.getSize() : {width: size, height: size};
      const srcW = Math.max(1, Number(dims?.width) || size);
      const srcH = Math.max(1, Number(dims?.height) || size);

      if(bitmap && bitmap.length >= srcW * srcH * 4) {
        for(let y = 0; y < size; ++y) {
          const sy = Math.min(srcH - 1, Math.floor((y * srcH) / size));
          for(let x = 0; x < size; ++x) {
            const sx = Math.min(srcW - 1, Math.floor((x * srcW) / size));
            const srcIdx = (sy * srcW + sx) * 4;
            const dstIdx = (y * size + x) * 4;
            // Electron nativeImage.toBitmap() returns BGRA little-endian pixels.
            rgba[dstIdx] = bitmap[srcIdx + 2];
            rgba[dstIdx + 1] = bitmap[srcIdx + 1];
            rgba[dstIdx + 2] = bitmap[srcIdx];
            rgba[dstIdx + 3] = bitmap[srcIdx + 3];
          }
        }
        return rgba;
      }
    } catch(_error) {}
  }

  drawDefaultBaseCircle(rgba, size);
  return rgba;
}

function formatBadgeText(count) {
  const normalized = Math.max(0, Math.floor(Number(count) || 0));
  if(normalized <= 0) {
    return '';
  }
  return normalized > 99 ? '99+' : String(normalized);
}

function drawUnreadBadgeOverlay(rgba, size, badgeText) {
  const chars = badgeText.split('');
  const scale = 2;
  const glyphW = 3 * scale;
  const glyphH = 5 * scale;
  const gap = chars.length >= 3 ? 1 : 2;
  const textW = chars.length * glyphW + Math.max(0, chars.length - 1) * gap;

  const pillH = 16;
  const pillW = Math.min(size - 2, Math.max(pillH, textW + 8));
  const radius = pillH / 2;
  const x0 = size - pillW - 1;
  const cy = size - radius - 1;
  const leftCx = x0 + radius;
  const rightCx = x0 + pillW - radius;

  for(let y = 0; y < size; ++y) {
    for(let x = 0; x < size; ++x) {
      const qx = Math.max(leftCx, Math.min(rightCx, x + 0.5));
      const dist = Math.hypot((x + 0.5) - qx, (y + 0.5) - cy);
      if(dist <= radius + 1.0) {
        const outerAlpha = Math.min(1, Math.max(0, radius + 0.9 - dist));
        blendPixel(rgba, size, x, y, 255, 255, 255, outerAlpha * 0.92);
      }
      if(dist <= radius - 0.1) {
        const fillAlpha = Math.min(1, Math.max(0, radius - 0.2 - dist));
        blendPixel(rgba, size, x, y, 255, 59, 48, fillAlpha);
      }
    }
  }

  let cursorX = Math.round(x0 + (pillW - textW) / 2);
  const textY = Math.round(cy - glyphH / 2);

  for(const ch of chars) {
    const glyph = BADGE_GLYPHS_3X5[ch];
    if(glyph) {
      for(let row = 0; row < glyph.length; ++row) {
        const line = glyph[row];
        for(let col = 0; col < line.length; ++col) {
          if(line[col] !== '1') {
            continue;
          }
          for(let dy = 0; dy < scale; ++dy) {
            for(let dx = 0; dx < scale; ++dx) {
              blendPixel(rgba, size, cursorX + col * scale + dx, textY + row * scale + dy, 255, 255, 255, 1);
            }
          }
        }
      }
    }
    cursorX += glyphW + gap;
  }
}

function renderBadgedTrayPng({rawIcon = null, baseIcon = null, count = 0} = {}) {
  const badgeText = formatBadgeText(count);
  if(!badgeText) {
    return null;
  }

  const rgba = extractBaseRgbaBuffer(rawIcon, baseIcon, BADGE_CANVAS_SIZE);
  drawUnreadBadgeOverlay(rgba, BADGE_CANVAS_SIZE, badgeText);
  return encodeRgbaToPng(rgba, BADGE_CANVAS_SIZE, BADGE_CANVAS_SIZE);
}

function createBadgedTrayIcon({
  nativeImage,
  baseIcon = null,
  rawIcon = null,
  count = 0,
  platform = process.platform
} = {}) {
  const badgeText = formatBadgeText(count);
  if(!badgeText || !nativeImage) {
    return null;
  }

  const hasBufferApi = typeof nativeImage.createFromBuffer === 'function';
  const hasDataUrlApi = typeof nativeImage.createFromDataURL === 'function';
  if(!hasBufferApi && !hasDataUrlApi) {
    return null;
  }

  try {
    const pngBuffer = renderBadgedTrayPng({rawIcon, baseIcon, count});
    if(!pngBuffer) {
      return null;
    }

    const targetSize = platform === 'darwin' ? 16 : 22;
    let icon = null;

    if(hasBufferApi) {
      icon = nativeImage.createFromBuffer(pngBuffer, {
        width:       targetSize,
        height:      targetSize,
        scaleFactor: BADGE_CANVAS_SIZE / targetSize
      });
    } else if(hasDataUrlApi) {
      const dataUrl = `data:image/png;base64,${pngBuffer.toString('base64')}`;
      icon = nativeImage.createFromDataURL(dataUrl);
      if(icon && typeof icon.resize === 'function') {
        icon = icon.resize({width: targetSize, height: targetSize});
      }
    }

    if(!icon || (typeof icon.isEmpty === 'function' && icon.isEmpty())) {
      return null;
    }

    return icon;
  } catch(error) {
    console.warn('Failed to render tray unread badge icon:', error?.message || error);
    return null;
  }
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
    return {icon: null, rawIcon: null, iconPath: null};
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

      return {icon, rawIcon: raw, iconPath: candidate};
    } catch(error) {
      console.warn(`Failed to load tray icon (${candidate}):`, error?.message || error);
    }
  }

  return {icon: null, rawIcon: null, iconPath: null};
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
        : DEFAULT_DESKTOP_PREFS.closeToTray,
      minimizeToTray: typeof parsed.minimizeToTray === 'boolean'
        ? parsed.minimizeToTray
        : DEFAULT_DESKTOP_PREFS.minimizeToTray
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

  const payloadObj = {
    closeToTray: Boolean(prefs?.closeToTray)
  };
  if(prefs?.minimizeToTray) {
    payloadObj.minimizeToTray = true;
  }

  const tmpPath = `${prefsPath}.tmp.${process.pid}.${Date.now()}`;
  try {
    fs.mkdirSync(path.dirname(prefsPath), {recursive: true});
    const payload = `${JSON.stringify(payloadObj, null, 2)}\n`;
    fs.writeFileSync(tmpPath, payload, {encoding: 'utf8', mode: 0o600});
    fs.renameSync(tmpPath, prefsPath);
    return true;
  } catch(error) {
    console.warn(`Failed to save desktop preferences (${prefsPath}):`, error?.message || error);
    try {
      if(fs.existsSync(tmpPath)) {
        fs.unlinkSync(tmpPath);
      }
    } catch(_cleanupError) {}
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
  let lastBadgeText = '';
  let lastBadgeCount = null;
  const unreadCounts = createInitialUnreadCounts();
  const badgeIconCache = new Map();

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
  let baseIcon = null;
  let rawIcon = null;
  let resolvedIconPath = null;

  if(typeof Tray === 'function') {
    const loaded = createTrayIcon(nativeImage, candidateIcons, platform);
    if(loaded.icon) {
      try {
        tray = new Tray(loaded.icon);
        baseIcon = loaded.icon;
        rawIcon = loaded.rawIcon;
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

  function syncAppAndTrayBadge() {
    const totalUnread = getTotalUnread(unreadCounts);
    const badgeText = formatBadgeText(totalUnread);

    if(totalUnread !== lastBadgeCount) {
      lastBadgeCount = totalUnread;
      try {
        app?.setBadgeCount?.(totalUnread);
      } catch(_error) {}
    }

    if(!tray || badgeText === lastBadgeText) {
      return;
    }

    lastBadgeText = badgeText;

    if(!badgeText) {
      if(baseIcon) {
        tray.setImage?.(baseIcon);
      }
      return;
    }

    let badgedIcon = badgeIconCache.get(badgeText);
    if(!badgedIcon) {
      badgedIcon = createBadgedTrayIcon({
        nativeImage,
        baseIcon,
        rawIcon,
        count: totalUnread,
        platform
      });
      if(badgedIcon) {
        if(badgeIconCache.size >= MAX_BADGE_CACHE_ENTRIES) {
          badgeIconCache.clear();
        }
        badgeIconCache.set(badgeText, badgedIcon);
      }
    }

    if(badgedIcon) {
      tray.setImage?.(badgedIcon);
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

    syncAppAndTrayBadge();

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
    saveDesktopPrefs(resolvedPrefsPath, {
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
    syncAppAndTrayBadge();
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

    badgeIconCache.clear();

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
  createBadgedTrayIcon,
  createTrayManager,
  DEFAULT_DESKTOP_PREFS,
  DESKTOP_PREFS_CHANNELS,
  DESKTOP_PREFS_FILENAME,
  encodeRgbaToPng,
  formatBadgeText,
  formatTrayTooltip,
  loadDesktopPrefs,
  renderBadgedTrayPng,
  resolveIconPath,
  saveDesktopPrefs
};
