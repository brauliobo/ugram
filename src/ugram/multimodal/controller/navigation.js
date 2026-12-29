import {
  clampBounds,
  DEFAULT_DRAWER_WIDTH,
  getElectronMultimodalApi,
  getModeMeta,
  isValidMode
} from '@/ugram/multimodal/constants';
import {getPlatformHost} from '@/ugram/platform';
import {
  applyExternalState,
  emitState,
  getSnapshot,
  postBroadcast,
  resolveDrawerWidth,
  shouldUseOverlay,
  state,
  supportsDrawerInset
} from '@/ugram/multimodal/controller/state';
import {refreshTelegramAccountsImpl} from '@/ugram/multimodal/controller/accounts';

export async function syncOverlayAndInsetImpl({silent = false} = {}) {
  const mmApi = getElectronMultimodalApi();
  const nextOverlay = shouldUseOverlay(mmApi);
  const nextRightInset = state.bridgeOpen ? resolveDrawerWidth() : 0;
  const changed = state.overlayVisible !== nextOverlay || state.drawerRightInset !== nextRightInset;
  state.overlayVisible = nextOverlay;
  state.drawerRightInset = nextRightInset;
  if(changed && !silent) {
    emitState();
  }
  if(supportsDrawerInset(mmApi)) {
    if(changed && typeof mmApi.setOverlayVisible === 'function') {
      await mmApi.setOverlayVisible({open: nextOverlay, rightInset: nextRightInset});
    }
  } else if(mmApi && typeof mmApi.setOverlayVisible === 'function') {
    await mmApi.setOverlayVisible(nextOverlay);
  }
  return {overlayVisible: nextOverlay, rightInset: nextRightInset};
}

export async function setOverlayVisibleImpl(visibleOrOptions, {silent = false} = {}) {
  const mmApi = getElectronMultimodalApi();
  if(visibleOrOptions && typeof visibleOrOptions === 'object') {
    const nextOverlay = visibleOrOptions.hideView !== undefined
      ? Boolean(visibleOrOptions.hideView)
      : (visibleOrOptions.open !== undefined ? Boolean(visibleOrOptions.open) : state.overlayVisible);
    const nextInset = visibleOrOptions.rightInset !== undefined
      ? Math.max(0, Math.round(Number(visibleOrOptions.rightInset) || 0))
      : state.drawerRightInset;
    const changed = state.overlayVisible !== nextOverlay || state.drawerRightInset !== nextInset;
    state.overlayVisible = nextOverlay;
    state.drawerRightInset = nextInset;
    if(changed && !silent) {
      emitState();
    }
    if(changed && mmApi && typeof mmApi.setOverlayVisible === 'function') {
      await mmApi.setOverlayVisible({open: nextOverlay, rightInset: nextInset});
    }
    return nextOverlay;
  }

  const next = Boolean(visibleOrOptions);
  const changed = state.overlayVisible !== next;
  state.overlayVisible = next;
  if(changed && !silent) {
    emitState();
  }
  if(changed && mmApi && typeof mmApi.setOverlayVisible === 'function') {
    await mmApi.setOverlayVisible(next);
  }
  return next;
}

export function setDrawerWidthImpl(width) {
  const parsed = Math.max(240, Math.min(720, Math.round(Number(width) || DEFAULT_DRAWER_WIDTH)));
  if(state.drawerWidth === parsed) {
    return parsed;
  }
  state.drawerWidth = parsed;
  if(state.bridgeOpen) {
    void syncOverlayAndInsetImpl();
  } else {
    emitState();
  }
  return parsed;
}

export async function switchModeImpl(mode) {
  if(!isValidMode(mode)) {
    throw new Error(`Unsupported Ugram mode: ${String(mode)}`);
  }
  let changed = state.activeMode !== mode;
  state.activeMode = mode;
  if(state.accountMenuOpen) {
    state.accountMenuOpen = false;
    changed = true;
  }
  const mmApi = getElectronMultimodalApi();
  if(mmApi) {
    if(!state.isElectronMultimodal) {
      state.isElectronMultimodal = true;
      changed = true;
    }
    const remoteState = await mmApi.switchMode(mode);
    if(remoteState && typeof remoteState === 'object') {
      if(applyExternalState(remoteState, {silent: true})) {
        changed = true;
      }
    }
    if(supportsDrawerInset(mmApi)) {
      const prevOverlay = state.overlayVisible;
      const prevInset = state.drawerRightInset;
      await syncOverlayAndInsetImpl({silent: true});
      if(state.overlayVisible !== prevOverlay || state.drawerRightInset !== prevInset) {
        changed = true;
      }
    } else {
      const shouldOverlay = shouldUseOverlay(mmApi);
      if(state.overlayVisible !== shouldOverlay) {
        await setOverlayVisibleImpl(shouldOverlay, {silent: true});
        changed = true;
      }
    }
    if((mode !== 'telegram' || state.isShellHost || state.isolatedShell) && state.lastBounds && typeof mmApi.setBounds === 'function') {
      await mmApi.setBounds(state.lastBounds);
    }
  } else {
    const nextOverlay = shouldUseOverlay();
    if(state.overlayVisible !== nextOverlay) {
      state.overlayVisible = nextOverlay;
      changed = true;
    }
  }
  if(mode === 'telegram') {
    void refreshTelegramAccountsImpl();
  }
  if(changed) {
    emitState();
  }
  return getSnapshot();
}

export function setBoundsImpl(rect) {
  if(!rect || typeof rect !== 'object') {
    return;
  }
  const rounded = clampBounds(rect);
  const prev = state.lastBounds;
  if(prev && prev.x === rounded.x && prev.y === rounded.y && prev.width === rounded.width && prev.height === rounded.height) {
    return;
  }
  state.lastBounds = rounded;
  const mmApi = getElectronMultimodalApi();
  if(mmApi && typeof mmApi.setBounds === 'function') {
    return mmApi.setBounds(rounded);
  }
}

export function toggleBridgeImpl(force) {
  const next = typeof force === 'boolean' ? force : !state.bridgeOpen;
  if(next === state.bridgeOpen) {
    return next;
  }
  state.bridgeOpen = next;
  const mmApi = getElectronMultimodalApi();
  if(supportsDrawerInset(mmApi)) {
    void syncOverlayAndInsetImpl();
    emitState();
    return next;
  }
  const shouldOverlay = shouldUseOverlay(mmApi);
  if(state.overlayVisible !== shouldOverlay) {
    void setOverlayVisibleImpl(shouldOverlay);
  } else {
    emitState();
  }
  return next;
}

export function openCompanionWindowImpl(mode, customUrl) {
  const meta = getModeMeta(mode);
  const targetUrl = customUrl || state.views[meta.id]?.url || meta.url;
  if(typeof window === 'undefined' || typeof window.open !== 'function') {
    return null;
  }
  const popup = window.open(targetUrl, `ugram_companion_${meta.id}`, 'width=1120,height=800');
  if(popup) {
    state.companionWindows[meta.id] = popup;
    try {
      popup.focus();
    } catch(_err) {}
  }
  return popup;
}

export async function navigateImpl(mode, url) {
  const targetMode = isValidMode(mode) ? mode : state.activeMode;
  const targetUrl = typeof url === 'string' && url.trim() ? url.trim() : getModeMeta(targetMode).url;
  state.views[targetMode] = {
    ...state.views[targetMode],
    url: targetUrl
  };
  const mmApi = getElectronMultimodalApi();
  if(mmApi && typeof mmApi.navigate === 'function') {
    await mmApi.navigate(targetMode, targetUrl);
  } else if(targetMode !== 'telegram') {
    openCompanionWindowImpl(targetMode, targetUrl);
  }
  emitState();
}

export async function reloadImpl(mode, ignoreCache = false) {
  const targetMode = isValidMode(mode) ? mode : state.activeMode;
  const mmApi = getElectronMultimodalApi();
  if(mmApi && typeof mmApi.reload === 'function') {
    await mmApi.reload(targetMode, {ignoreCache: Boolean(ignoreCache)});
  } else if(targetMode !== 'telegram') {
    openCompanionWindowImpl(targetMode);
  }
}

export async function goBackImpl(mode) {
  const targetMode = isValidMode(mode) ? mode : state.activeMode;
  const mmApi = getElectronMultimodalApi();
  if(mmApi && typeof mmApi.goBack === 'function') {
    await mmApi.goBack(targetMode);
  }
}

export async function goForwardImpl(mode) {
  const targetMode = isValidMode(mode) ? mode : state.activeMode;
  const mmApi = getElectronMultimodalApi();
  if(mmApi && typeof mmApi.goForward === 'function') {
    await mmApi.goForward(targetMode);
  }
}

export async function openExternalViewImpl(mode) {
  const targetMode = isValidMode(mode) ? mode : state.activeMode;
  const mmApi = getElectronMultimodalApi();
  if(mmApi && typeof mmApi.openExternalView === 'function') {
    await mmApi.openExternalView(targetMode);
    return;
  }
  const targetUrl = state.views[targetMode]?.url || getModeMeta(targetMode).url;
  const host = getPlatformHost();
  if(host.isNative && typeof host.shell.openExternal === 'function') {
    host.shell.openExternal(targetUrl);
    return;
  }
  openCompanionWindowImpl(targetMode, targetUrl);
}

export function showToastImpl(message, kind = 'info', duration = 3200) {
  if(state.isPopoverHost && message) {
    postBroadcast({type: 'shell-toast', message: String(message), kind, duration});
  }
  if(state.toastTimer) {
    clearTimeout(state.toastTimer);
    state.toastTimer = null;
  }
  if(!message) {
    state.lastToast = null;
    emitState();
    return;
  }
  const toast = {
    id: Date.now(),
    message: String(message),
    kind,
    createdAt: Date.now()
  };
  state.lastToast = toast;
  emitState();
  if(duration > 0) {
    state.toastTimer = setTimeout(() => {
      if(state.lastToast && state.lastToast.id === toast.id) {
        state.lastToast = null;
        state.toastTimer = null;
        emitState();
      }
    }, duration);
  }
}
