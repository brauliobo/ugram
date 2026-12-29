const {
  EXTERNAL_SERVICE_CONFIG,
  isExternalMode,
  isValidMode,
  isWebContentsUsable,
  SHELL_TARGET
} = require('../multimodalConstants');

const WORKSPACE_SHORTCUT_MAP = {
  '1':      'telegram',
  'Digit1': 'telegram',
  '2':      'x',
  'Digit2': 'x',
  '3':      'whatsapp',
  'Digit3': 'whatsapp',
  '4':      'reddit',
  'Digit4': 'reddit'
};

function resolveShellInputShortcut(input, {platform = process.platform} = {}) {
  if(!input || input.type !== 'keyDown') {
    return null;
  }

  const isMac = platform === 'darwin';
  const primary = isMac ? Boolean(input.meta) : Boolean(input.control || input.meta);
  const alt = Boolean(input.alt);
  const shift = Boolean(input.shift);
  const key = typeof input.key === 'string' ? input.key : '';
  const lowerKey = key.toLowerCase();
  const code = typeof input.code === 'string' ? input.code : '';

  // Workspace switching: Ctrl/Cmd + 1..4
  if(primary && !alt && !shift) {
    const targetMode = WORKSPACE_SHORTCUT_MAP[code] || WORKSPACE_SHORTCUT_MAP[key];
    if(targetMode && isValidMode(targetMode)) {
      return {type: 'switchMode', mode: targetMode};
    }
  }

  // Chrome Back / Forward: Alt+Left/Right (Linux/Windows) and Cmd+[/] or Cmd+Left/Right (macOS)
  if((alt && !primary && !shift && (key === 'ArrowLeft' || code === 'ArrowLeft')) ||
    (isMac && primary && !alt && !shift && (key === '[' || code === 'BracketLeft' || key === 'ArrowLeft' || code === 'ArrowLeft'))) {
    return {type: 'back'};
  }
  if((alt && !primary && !shift && (key === 'ArrowRight' || code === 'ArrowRight')) ||
    (isMac && primary && !alt && !shift && (key === ']' || code === 'BracketRight' || key === 'ArrowRight' || code === 'ArrowRight'))) {
    return {type: 'forward'};
  }

  // Chrome Home: Alt+Home
  if(alt && !primary && !shift && (key === 'Home' || code === 'Home')) {
    return {type: 'home'};
  }

  // Chrome Reload / Hard Reload: Ctrl/Cmd+R, Ctrl/Cmd+Shift+R, F5, Ctrl+F5
  if((primary && !alt && (lowerKey === 'r' || code === 'KeyR')) ||
    (!alt && (key === 'F5' || code === 'F5'))) {
    const hard = shift || (primary && (key === 'F5' || code === 'F5'));
    return {type: 'reload', ignoreCache: hard};
  }

  // Chrome Zoom: Ctrl/Cmd + = / + / - / 0 (works both shifted and unshifted, including Ctrl+=)
  if(primary && !alt) {
    if(key === '+' || key === '=' || code === 'Equal' || code === 'NumpadAdd') {
      return {type: 'zoom', delta: 1};
    }
    if(key === '-' || key === '_' || code === 'Minus' || code === 'NumpadSubtract') {
      return {type: 'zoom', delta: -1};
    }
    if(key === '0' || code === 'Digit0' || code === 'Numpad0') {
      return {type: 'zoom', delta: 0};
    }
  }

  return null;
}

function createShortcutHandlers({
  getActiveMode,
  getWebContents,
  switchMode,
  goBack,
  goForward,
  navigate,
  reload
}) {
  function applyZoomShortcut(mode, delta) {
    if(mode === 'telegram' || mode === SHELL_TARGET) {
      const tgWc = getWebContents('telegram', {createIfMissing: false});
      const scaleDelta = delta === 0 ? 0 : (delta > 0 ? 5 : -5);
      tgWc?.executeJavaScript?.(`window.__ugramApplyScaleShortcut?.(${scaleDelta})`, true)?.catch?.(() => {});
      return;
    }

    if(isExternalMode(mode)) {
      const wc = getWebContents(mode, {createIfMissing: false});
      if(!isWebContentsUsable(wc) || typeof wc.setZoomLevel !== 'function') {
        return;
      }
      if(delta === 0) {
        wc.setZoomLevel(0);
        return;
      }
      const current = typeof wc.getZoomLevel === 'function' ? Number(wc.getZoomLevel()) || 0 : 0;
      const next = Math.max(-3, Math.min(3, Math.round((current + delta * 0.5) * 10) / 10));
      wc.setZoomLevel(next);
    }
  }

  function triggerNavigationBack(targetMode) {
    const mode = isValidMode(targetMode) ? targetMode : getActiveMode();
    if(isExternalMode(mode)) {
      goBack(mode);
      return;
    }
    const tgWc = getWebContents('telegram', {createIfMissing: false});
    if(isWebContentsUsable(tgWc)) {
      tgWc.executeJavaScript?.('window.appNavigationController?.back?.()', true)?.catch?.(() => {});
    }
  }

  function triggerNavigationForward(targetMode) {
    const mode = isValidMode(targetMode) ? targetMode : getActiveMode();
    if(isExternalMode(mode)) {
      goForward(mode);
    }
  }

  function triggerNavigationHome(targetMode) {
    const mode = isValidMode(targetMode) ? targetMode : getActiveMode();
    if(!isExternalMode(mode)) {
      return;
    }
    const homeUrl = EXTERNAL_SERVICE_CONFIG[mode]?.url;
    if(homeUrl) {
      void navigate(mode, homeUrl).catch(() => {});
    }
  }

  function bindWorkspaceShortcutInput(wc, viewMode = null) {
    if(!wc || typeof wc.on !== 'function') {
      return;
    }
    wc.on('before-input-event', (event, input) => {
      const resolved = resolveShellInputShortcut(input);
      if(!resolved) {
        return;
      }

      const effectiveMode = isValidMode(viewMode) ? viewMode : getActiveMode();

      if(resolved.type === 'switchMode') {
        event.preventDefault();
        void switchMode(resolved.mode);
        return;
      }

      if(resolved.type === 'back') {
        event.preventDefault();
        triggerNavigationBack(effectiveMode);
        return;
      }

      if(resolved.type === 'forward') {
        event.preventDefault();
        triggerNavigationForward(effectiveMode);
        return;
      }

      if(resolved.type === 'home') {
        if(!isExternalMode(effectiveMode)) {
          return;
        }
        event.preventDefault();
        triggerNavigationHome(effectiveMode);
        return;
      }

      if(resolved.type === 'reload') {
        if(effectiveMode === 'telegram' && !resolved.ignoreCache) {
          return;
        }
        event.preventDefault();
        reload(effectiveMode, {ignoreCache: resolved.ignoreCache});
        return;
      }

      if(resolved.type === 'zoom') {
        event.preventDefault();
        applyZoomShortcut(effectiveMode, resolved.delta);
      }
    });
  }

  return {
    applyZoomShortcut,
    bindWorkspaceShortcutInput,
    triggerNavigationBack,
    triggerNavigationForward,
    triggerNavigationHome
  };
}

module.exports = {
  createShortcutHandlers,
  resolveShellInputShortcut
};
