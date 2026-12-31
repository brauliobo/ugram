import IS_TOUCH_SUPPORTED from '@environment/touchSupport';
import EventListenerBase from '@helpers/eventListenerBase';
import {IS_PREVIEW} from '@config/debug';
import {getAppWindow, onAppWindowChange} from '@helpers/appWindow';
import {getPlatformMultimodal} from '@/ugram/platform';

const FOCUS_EVENT_NAME = IS_TOUCH_SUPPORTED ? 'touchstart' : 'mousemove';
const DO_NOT_IDLE = IS_PREVIEW; // the preview window is never focused — don't let it look idle

export function getCurrentTelegramAccountNumber(win) {
  try {
    const search = win?.location?.search || '';
    const raw = new URLSearchParams(search).get('account');
    const parsed = raw ? Number(raw) : 1;
    return Number.isInteger(parsed) && parsed >= 1 && parsed <= 4 ? parsed : 1;
  } catch(_err) {
    return 1;
  }
}

export function isMultimodalStateBackgrounded(state, currentAccountNumber) {
  if(!state || typeof state !== 'object') {
    return false;
  }
  if(state.windowVisible === false || state.windowFocused === false) {
    return true;
  }
  if(state.isolatedShell && (state.activeMode !== 'telegram' || state.overlayVisible)) {
    return true;
  }
  if(state.isolatedShell && currentAccountNumber !== undefined && currentAccountNumber !== null) {
    const rawActive = state.accounts?.telegram?.activeAccountNumber ?? state.accounts?.telegram?.activeAccountId;
    if(rawActive !== undefined && rawActive !== null && rawActive !== '') {
      const activeNumber = Number(rawActive);
      if(Number.isFinite(activeNumber) && activeNumber !== Number(currentAccountNumber)) {
        return true;
      }
    }
  }
  return false;
}

export function isWindowForeground(win) {
  if(!win) {
    return false;
  }
  const doc = win.document;
  if(doc?.hidden || doc?.visibilityState === 'hidden') {
    return false;
  }
  if(typeof doc?.hasFocus === 'function' && !doc.hasFocus()) {
    return false;
  }
  return true;
}

export class IdleController extends EventListenerBase {
  constructor(options = {}) {
    super();
    const {
      win = getAppWindow(),
      multimodal = getPlatformMultimodal(),
      autoBindAppWindow = true
    } = options;
    this.hostBackgrounded = false;
    this.activityListening = false;
    this.onBlur = () => {
      this.isIdle = true;
    };
    this.onActive = () => {
      if(!this.canBeActive()) {
        this.isIdle = true;
        return;
      }
      this.isIdle = false;
    };
    this.onActivity = () => {
      if(!this.canBeActive()) {
        return;
      }
      this.isIdle = false;
    };
    this.onVisibilityChange = () => {
      const doc = this.boundWindow?.document;
      if(doc?.hidden || doc?.visibilityState === 'hidden') {
        this.isIdle = true;
      } else if(this.canBeActive()) {
        this.isIdle = false;
      }
    };
    this._isIdle = !DO_NOT_IDLE;
    if(this._isIdle) {
      this.focusPromise = new Promise((resolve) => {
        this.focusResolve = resolve;
      });
    } else {
      this.focusPromise = Promise.resolve();
      this.focusResolve = () => {};
    }
    this.addEventListener('change', (idle) => {
      this.syncActivityListener();
      if(idle) {
        this.focusPromise = new Promise((resolve) => {
          this.focusResolve = resolve;
        });
      } else {
        this.focusResolve();
      }
    });
    // Track blur/focus/visibility/activity on whichever window the app currently lives in — the tab, or the
    // Document PiP window while popped out. Bound to the MAIN window only, the app would look idle the
    // instant the user focuses the PiP (the tab blurs) and pause every animation (media spoilers go
    // blank); and PiP mouse activity would never reach it to wake it back up.
    if(win) {
      this.bindWindow(win, false);
    }
    if(autoBindAppWindow) {
      this.unsubAppWindow = onAppWindowChange((nextWin) => this.bindWindow(nextWin, true));
    }
    this.bindMultimodal(multimodal);
  }

  canBeActive() {
    if(this.hostBackgrounded) {
      return false;
    }
    return isWindowForeground(this.boundWindow);
  }

  applyHostState(state) {
    const nextBackgrounded = isMultimodalStateBackgrounded(state, getCurrentTelegramAccountNumber(this.boundWindow));
    this.hostBackgrounded = nextBackgrounded;
    if(nextBackgrounded) {
      this.isIdle = true;
    } else if(this.canBeActive()) {
      this.isIdle = false;
    }
  }

  bindMultimodal(multimodal) {
    this.unsubMultimodal?.();
    this.unsubMultimodal = undefined;
    if(!multimodal) {
      return;
    }
    if(typeof multimodal.onStateChange === 'function') {
      const unsub = multimodal.onStateChange((state) => {
        this.applyHostState(state);
      });
      if(typeof unsub === 'function') {
        this.unsubMultimodal = unsub;
      }
    }
    if(typeof multimodal.getState === 'function') {
      Promise.resolve(multimodal.getState()).then((state) => {
        this.applyHostState(state);
      }).catch(() => {});
    }
  }

  syncActivityListener() {
    const win = this.boundWindow;
    if(!win) {
      return;
    }
    if(this._isIdle && !this.activityListening) {
      win.addEventListener(FOCUS_EVENT_NAME, this.onActivity, {passive: true});
      this.activityListening = true;
    } else if(!this._isIdle && this.activityListening) {
      win.removeEventListener(FOCUS_EVENT_NAME, this.onActivity);
      this.activityListening = false;
    }
  }

  bindWindow(win, isSwitch) {
    const prev = this.boundWindow;
    if(prev) {
      prev.removeEventListener('blur', this.onBlur);
      prev.removeEventListener('pagehide', this.onBlur);
      prev.removeEventListener('focus', this.onActive);
      prev.removeEventListener(FOCUS_EVENT_NAME, this.onActivity);
      prev.document?.removeEventListener('visibilitychange', this.onVisibilityChange);
      this.activityListening = false;
    }
    this.boundWindow = win;
    if(!win) {
      return;
    }
    win.addEventListener('blur', this.onBlur);
    win.addEventListener('pagehide', this.onBlur);
    win.addEventListener('focus', this.onActive);
    win.document?.addEventListener('visibilitychange', this.onVisibilityChange);
    // * Prevent setting online after reloading page — wake on the first foreground activity in this window
    this.syncActivityListener();
    // Moving the app INTO a window (PiP pop-in/out) is itself active use of that window — wake up so
    // animations keep playing even though the window we left has just blurred.
    if(isSwitch && !this.hostBackgrounded && !win.document?.hidden) {
      this.isIdle = false;
    }
  }

  dispose() {
    this.unsubAppWindow?.();
    this.unsubAppWindow = undefined;
    this.unsubMultimodal?.();
    this.unsubMultimodal = undefined;
    this.bindWindow(undefined, false);
  }

  getFocusPromise() {
    return this.focusPromise;
  }

  get isIdle() {
    return this._isIdle;
  }

  set isIdle(value) {
    if(this._isIdle === value) {
      return;
    }
    if(DO_NOT_IDLE && value) {
      return;
    }
    this._isIdle = value;
    this.dispatchEvent('change', value);
  }
}

const idleController = new IdleController();
export default idleController;
