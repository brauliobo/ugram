const fs = require('node:fs');
const path = require('node:path');
const {isWindowUsable} = require('./multimodalConstants');

const WINDOW_STATE_FILENAME = 'ugram-window-state.json';
const DEFAULT_WINDOW_BOUNDS = Object.freeze({
  width:  1280,
  height: 860
});
const MIN_WINDOW_WIDTH = 900;
const MIN_WINDOW_HEIGHT = 640;
const DEFAULT_SAVE_DEBOUNCE_MS = 250;
const MIN_VISIBLE_OVERLAP_X = 80;
const MIN_VISIBLE_OVERLAP_Y = 60;
const TOP_EDGE_TOLERANCE_PX = 24;

const PERSIST_EVENTS = Object.freeze([
  'resize',
  'move',
  'maximize',
  'unmaximize',
  'enter-full-screen',
  'leave-full-screen'
]);

function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

function getDisplayWorkAreas(screen) {
  if(!screen || typeof screen.getAllDisplays !== 'function') {
    return [];
  }

  try {
    const displays = screen.getAllDisplays();
    if(!Array.isArray(displays)) {
      return [];
    }

    return displays
      .map((display) => display?.workArea || display?.bounds || null)
      .filter((area) => area &&
        isFiniteNumber(area.x) &&
        isFiniteNumber(area.y) &&
        isFiniteNumber(area.width) &&
        isFiniteNumber(area.height) &&
        area.width > 0 &&
        area.height > 0);
  } catch(_error) {
    return [];
  }
}

function isBoundsVisibleOnDisplays(bounds, workAreas) {
  if(!bounds ||
    !isFiniteNumber(bounds.x) ||
    !isFiniteNumber(bounds.y) ||
    !isFiniteNumber(bounds.width) ||
    !isFiniteNumber(bounds.height)) {
    return false;
  }

  if(!Array.isArray(workAreas) || workAreas.length === 0) {
    return true;
  }

  const requiredX = Math.min(MIN_VISIBLE_OVERLAP_X, Math.max(1, bounds.width));
  const requiredY = Math.min(MIN_VISIBLE_OVERLAP_Y, Math.max(1, bounds.height));

  for(const area of workAreas) {
    const overlapX = Math.min(bounds.x + bounds.width, area.x + area.width) - Math.max(bounds.x, area.x);
    const overlapY = Math.min(bounds.y + bounds.height, area.y + area.height) - Math.max(bounds.y, area.y);
    const topReachable = bounds.y >= area.y - TOP_EDGE_TOLERANCE_PX && bounds.y < area.y + area.height - 32;

    if(overlapX >= requiredX && overlapY >= requiredY && topReachable) {
      return true;
    }
  }

  return false;
}

function createDefaultWindowState(defaultBounds = DEFAULT_WINDOW_BOUNDS) {
  const width = Math.max(MIN_WINDOW_WIDTH, Math.round(Number(defaultBounds?.width) || DEFAULT_WINDOW_BOUNDS.width));
  const height = Math.max(MIN_WINDOW_HEIGHT, Math.round(Number(defaultBounds?.height) || DEFAULT_WINDOW_BOUNDS.height));
  return {
    width,
    height,
    isMaximized:  false,
    isFullScreen: false
  };
}

function sanitizeWindowState(rawState, {screen = null, defaultBounds = DEFAULT_WINDOW_BOUNDS} = {}) {
  const fallback = createDefaultWindowState(defaultBounds);
  if(!rawState || typeof rawState !== 'object') {
    return fallback;
  }

  const width = isFiniteNumber(rawState.width) && rawState.width > 0
    ? Math.max(MIN_WINDOW_WIDTH, Math.round(rawState.width))
    : fallback.width;
  const height = isFiniteNumber(rawState.height) && rawState.height > 0
    ? Math.max(MIN_WINDOW_HEIGHT, Math.round(rawState.height))
    : fallback.height;

  const hasPosition = isFiniteNumber(rawState.x) && isFiniteNumber(rawState.y);
  const candidate = {
    ...(hasPosition ? {x: Math.round(rawState.x), y: Math.round(rawState.y)} : {}),
    width,
    height,
    isMaximized:  Boolean(rawState.isMaximized),
    isFullScreen: Boolean(rawState.isFullScreen)
  };

  if(hasPosition) {
    const workAreas = getDisplayWorkAreas(screen);
    if(workAreas.length > 0 && !isBoundsVisibleOnDisplays(candidate, workAreas)) {
      return fallback;
    }
  }

  return candidate;
}

function loadWindowState(statePath, {screen = null, defaultBounds = DEFAULT_WINDOW_BOUNDS} = {}) {
  const fallback = createDefaultWindowState(defaultBounds);
  if(typeof statePath !== 'string' || !statePath.trim()) {
    return fallback;
  }

  try {
    if(!fs.existsSync(statePath)) {
      return fallback;
    }

    const raw = fs.readFileSync(statePath, 'utf8');
    const parsed = JSON.parse(raw);
    return sanitizeWindowState(parsed, {screen, defaultBounds});
  } catch(error) {
    console.warn(`Failed to load window state (${statePath}):`, error?.message || error);
    return fallback;
  }
}

function saveWindowState(statePath, state) {
  if(typeof statePath !== 'string' || !statePath.trim() || !state || typeof state !== 'object') {
    return false;
  }

  const payloadObj = {
    ...(isFiniteNumber(state.x) ? {x: Math.round(state.x)} : {}),
    ...(isFiniteNumber(state.y) ? {y: Math.round(state.y)} : {}),
    width:        Math.max(MIN_WINDOW_WIDTH, Math.round(Number(state.width) || DEFAULT_WINDOW_BOUNDS.width)),
    height:       Math.max(MIN_WINDOW_HEIGHT, Math.round(Number(state.height) || DEFAULT_WINDOW_BOUNDS.height)),
    isMaximized:  Boolean(state.isMaximized),
    isFullScreen: Boolean(state.isFullScreen)
  };

  const tmpPath = `${statePath}.tmp.${process.pid}.${Date.now()}`;
  try {
    fs.mkdirSync(path.dirname(statePath), {recursive: true});
    const payload = `${JSON.stringify(payloadObj, null, 2)}\n`;
    fs.writeFileSync(tmpPath, payload, {encoding: 'utf8', mode: 0o600});
    fs.renameSync(tmpPath, statePath);
    return true;
  } catch(error) {
    console.warn(`Failed to save window state (${statePath}):`, error?.message || error);
    try {
      if(fs.existsSync(tmpPath)) {
        fs.unlinkSync(tmpPath);
      }
    } catch(_cleanupError) {}
    return false;
  }
}

function createWindowStateManager({
  statePath = null,
  screen = null,
  defaultBounds = DEFAULT_WINDOW_BOUNDS,
  debounceMs = DEFAULT_SAVE_DEBOUNCE_MS
} = {}) {
  const state = loadWindowState(statePath, {screen, defaultBounds});
  let managedWindow = null;
  let saveTimer = null;
  let destroyed = false;

  function clearTimer() {
    if(saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
  }

  function captureFromWindow() {
    if(!isWindowUsable(managedWindow)) {
      return false;
    }

    const isMinimized = Boolean(managedWindow.isMinimized?.());
    const isMaximized = Boolean(managedWindow.isMaximized?.());
    const isFullScreen = Boolean(managedWindow.isFullScreen?.());

    if(!isMinimized) {
      let nextBounds = null;
      if(!isMaximized && !isFullScreen) {
        nextBounds = managedWindow.getBounds?.() || null;
      } else if(typeof managedWindow.getNormalBounds === 'function') {
        nextBounds = managedWindow.getNormalBounds() || null;
      }

      if(nextBounds &&
        isFiniteNumber(nextBounds.x) &&
        isFiniteNumber(nextBounds.y) &&
        isFiniteNumber(nextBounds.width) &&
        isFiniteNumber(nextBounds.height) &&
        nextBounds.width > 0 &&
        nextBounds.height > 0) {
        state.x = Math.round(nextBounds.x);
        state.y = Math.round(nextBounds.y);
        state.width = Math.max(MIN_WINDOW_WIDTH, Math.round(nextBounds.width));
        state.height = Math.max(MIN_WINDOW_HEIGHT, Math.round(nextBounds.height));
      }
    }

    state.isMaximized = isMaximized;
    state.isFullScreen = isFullScreen;
    return true;
  }

  function flush() {
    clearTimer();
    if(managedWindow) {
      captureFromWindow();
    }
    return saveWindowState(statePath, state);
  }

  function scheduleSave() {
    if(destroyed) {
      return;
    }

    captureFromWindow();
    clearTimer();
    if(debounceMs <= 0) {
      saveWindowState(statePath, state);
      return;
    }

    saveTimer = setTimeout(() => {
      saveTimer = null;
      if(!destroyed) {
        saveWindowState(statePath, state);
      }
    }, debounceMs);
    saveTimer.unref?.();
  }

  function onClose() {
    flush();
  }

  function detach() {
    clearTimer();
    if(managedWindow && typeof managedWindow.removeListener === 'function') {
      for(const eventName of PERSIST_EVENTS) {
        managedWindow.removeListener(eventName, scheduleSave);
      }
      managedWindow.removeListener('close', onClose);
    }
    managedWindow = null;
  }

  function manage(mainWindow) {
    detach();
    if(!isWindowUsable(mainWindow)) {
      return getState();
    }

    managedWindow = mainWindow;

    if(state.isFullScreen) {
      mainWindow.setFullScreen?.(true);
    } else if(state.isMaximized) {
      mainWindow.maximize?.();
    }

    if(typeof mainWindow.on === 'function') {
      for(const eventName of PERSIST_EVENTS) {
        mainWindow.on(eventName, scheduleSave);
      }
      mainWindow.on('close', onClose);
    }

    return getState();
  }

  function getState() {
    return {...state};
  }

  function destroy() {
    if(destroyed) {
      return;
    }
    destroyed = true;
    detach();
  }

  return {
    destroy,
    flush,
    getState,
    manage
  };
}

module.exports = {
  createDefaultWindowState,
  createWindowStateManager,
  DEFAULT_SAVE_DEBOUNCE_MS,
  DEFAULT_WINDOW_BOUNDS,
  getDisplayWorkAreas,
  isBoundsVisibleOnDisplays,
  loadWindowState,
  MIN_WINDOW_HEIGHT,
  MIN_WINDOW_WIDTH,
  sanitizeWindowState,
  saveWindowState,
  WINDOW_STATE_FILENAME
};
