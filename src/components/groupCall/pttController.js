import {isEditableTarget} from '@lib/desktopShortcuts';
import GROUP_CALL_STATE from '@lib/calls/groupCallState';
import userPreferences from '@lib/userPreferences';
import backend from '@backend';

export const PUSH_TO_TALK_NAMESPACE = 'pushToTalk';
export const PTT_RELEASE_DELAY_OPTIONS = [0, 100, 200, 500];

export const DEFAULT_PTT_SETTINGS = Object.freeze({
  enabled: false,
  shortcut: 'Space',
  releaseDelayMs: 200
});

const MODIFIER_CODES = new Set([
  'ControlLeft',
  'ControlRight',
  'ShiftLeft',
  'ShiftRight',
  'AltLeft',
  'AltRight',
  'MetaLeft',
  'MetaRight'
]);

const MODIFIER_KEYS = new Set([
  'control',
  'ctrl',
  'shift',
  'alt',
  'option',
  'meta',
  'cmd',
  'command',
  'super',
  'win',
  'os'
]);

const MODIFIER_CANONICAL = {
  ctrl: 'Ctrl',
  control: 'Ctrl',
  alt: 'Alt',
  option: 'Alt',
  shift: 'Shift',
  meta: 'Meta',
  cmd: 'Meta',
  command: 'Meta',
  super: 'Meta',
  win: 'Meta',
  os: 'Meta'
};

const DISPLAY_KEY_LABELS = {
  Space: 'Space',
  Backquote: '`',
  Minus: '-',
  Equal: '=',
  BracketLeft: '[',
  BracketRight: ']',
  Backslash: '\\',
  Semicolon: ';',
  Quote: '\'',
  Comma: ',',
  Period: '.',
  Slash: '/',
  Escape: 'Esc',
  Enter: 'Enter',
  Tab: 'Tab',
  Backspace: 'Backspace',
  CapsLock: 'CapsLock',
  ArrowUp: 'Up',
  ArrowDown: 'Down',
  ArrowLeft: 'Left',
  ArrowRight: 'Right'
};

function normalizePrimaryKey(rawKey) {
  if(typeof rawKey !== 'string') {
    return '';
  }
  const trimmed = rawKey === ' ' ? 'Space' : rawKey.trim();
  if(!trimmed) {
    return '';
  }
  const lower = trimmed.toLowerCase();
  if(lower === 'space' || lower === 'spacebar' || lower === ' ') {
    return 'Space';
  }
  if(/^[a-z]$/i.test(trimmed)) {
    return `Key${trimmed.toUpperCase()}`;
  }
  if(/^[0-9]$/.test(trimmed)) {
    return `Digit${trimmed}`;
  }
  if(/^key[a-z]$/i.test(trimmed)) {
    return `Key${trimmed.slice(3).toUpperCase()}`;
  }
  if(/^digit[0-9]$/i.test(trimmed)) {
    return `Digit${trimmed.slice(5)}`;
  }
  if(/^f([1-9]|1[0-9]|2[0-4])$/i.test(trimmed)) {
    return trimmed.toUpperCase();
  }
  return trimmed;
}

export function normalizePttShortcut(shortcut) {
  if(typeof shortcut !== 'string' || !shortcut.trim()) {
    return DEFAULT_PTT_SETTINGS.shortcut;
  }
  const parts = shortcut.split('+').map((part) => part.trim()).filter(Boolean);
  if(!parts.length) {
    return DEFAULT_PTT_SETTINGS.shortcut;
  }
  const modifiers = new Set();
  let primaryKey = '';
  for(const part of parts) {
    const lower = part.toLowerCase();
    const modifier = MODIFIER_CANONICAL[lower];
    if(modifier) {
      modifiers.add(modifier);
    } else if(!primaryKey) {
      primaryKey = normalizePrimaryKey(part);
    }
  }
  if(!primaryKey) {
    return DEFAULT_PTT_SETTINGS.shortcut;
  }
  const ordered = [];
  for(const mod of ['Ctrl', 'Alt', 'Shift', 'Meta']) {
    if(modifiers.has(mod)) {
      ordered.push(mod);
    }
  }
  ordered.push(primaryKey);
  return ordered.join('+');
}

export function normalizePttReleaseDelayMs(value) {
  const num = Number(value);
  if(!Number.isFinite(num) || num < 0) {
    return DEFAULT_PTT_SETTINGS.releaseDelayMs;
  }
  return Math.round(num);
}

export function normalizePttSettings(raw) {
  return {
    enabled: Boolean(raw?.enabled),
    shortcut: normalizePttShortcut(raw?.shortcut),
    releaseDelayMs: raw?.releaseDelayMs === undefined ?
      DEFAULT_PTT_SETTINGS.releaseDelayMs :
      normalizePttReleaseDelayMs(raw.releaseDelayMs)
  };
}

export function parsePttShortcut(shortcut) {
  const normalized = normalizePttShortcut(shortcut);
  const parts = normalized.split('+');
  const key = parts[parts.length - 1];
  const modSet = new Set(parts.slice(0, -1));
  const ctrl = modSet.has('Ctrl');
  const alt = modSet.has('Alt');
  const shift = modSet.has('Shift');
  const meta = modSet.has('Meta');
  return {
    alt,
    ctrl,
    hasModifier: ctrl || alt || shift || meta,
    hasNonShiftModifier: ctrl || alt || meta,
    key,
    meta,
    raw: normalized,
    shift
  };
}

export function capturePttShortcut(event) {
  if(!event) {
    return null;
  }
  const code = typeof event.code === 'string' ? event.code : '';
  const key = typeof event.key === 'string' ? event.key : '';
  if(MODIFIER_CODES.has(code) || MODIFIER_KEYS.has(key.toLowerCase())) {
    return null;
  }
  const primary = normalizePrimaryKey(code || key);
  if(!primary) {
    return null;
  }
  const parts = [];
  if(event.ctrlKey) parts.push('Ctrl');
  if(event.altKey) parts.push('Alt');
  if(event.shiftKey) parts.push('Shift');
  if(event.metaKey) parts.push('Meta');
  parts.push(primary);
  return normalizePttShortcut(parts.join('+'));
}

export function formatPttShortcut(shortcut) {
  const parsed = parsePttShortcut(shortcut);
  const parts = [];
  if(parsed.ctrl) parts.push('Ctrl');
  if(parsed.alt) parts.push('Alt');
  if(parsed.shift) parts.push('Shift');
  if(parsed.meta) parts.push('Meta');
  let keyLabel = DISPLAY_KEY_LABELS[parsed.key] || parsed.key;
  if(/^Key[A-Z]$/.test(parsed.key)) {
    keyLabel = parsed.key.slice(3);
  } else if(/^Digit[0-9]$/.test(parsed.key)) {
    keyLabel = parsed.key.slice(5);
  }
  parts.push(keyLabel);
  return parts.join(' + ');
}

export function getPushToTalkSettings(prefs = userPreferences) {
  const stored = prefs.getNamespace(PUSH_TO_TALK_NAMESPACE, {
    fallback: DEFAULT_PTT_SETTINGS
  });
  return normalizePttSettings(stored);
}

export function setPushToTalkSettings(patch, prefs = userPreferences) {
  const current = getPushToTalkSettings(prefs);
  const next = normalizePttSettings({
    ...current,
    ...patch
  });
  prefs.setNamespace(PUSH_TO_TALK_NAMESPACE, next);
  return next;
}

export function resetPushToTalkShortcut(prefs = userPreferences) {
  return setPushToTalkSettings({shortcut: DEFAULT_PTT_SETTINGS.shortcut}, prefs);
}

export function subscribePushToTalkSettings(listener, prefs = userPreferences) {
  return prefs.subscribeNamespace(PUSH_TO_TALK_NAMESPACE, (payload) => {
    listener(normalizePttSettings(payload?.value));
  });
}

function eventMatchesPrimaryKey(event, expectedKey) {
  const codeKey = normalizePrimaryKey(event.code);
  if(codeKey && codeKey === expectedKey) {
    return true;
  }
  const eventKey = normalizePrimaryKey(event.key);
  return Boolean(eventKey && eventKey === expectedKey);
}

export function matchesPttKeydown(event, parsedShortcut) {
  if(!event || !parsedShortcut) {
    return false;
  }
  if(!eventMatchesPrimaryKey(event, parsedShortcut.key)) {
    return false;
  }
  return Boolean(event.ctrlKey) === parsedShortcut.ctrl &&
    Boolean(event.altKey) === parsedShortcut.alt &&
    Boolean(event.shiftKey) === parsedShortcut.shift &&
    Boolean(event.metaKey) === parsedShortcut.meta;
}

export function matchesPttKeyup(event, parsedShortcut) {
  if(!event || !parsedShortcut) {
    return false;
  }
  if(eventMatchesPrimaryKey(event, parsedShortcut.key)) {
    return true;
  }
  const code = typeof event.code === 'string' ? event.code : '';
  const lowerKey = typeof event.key === 'string' ? event.key.toLowerCase() : '';
  if(parsedShortcut.ctrl && (code === 'ControlLeft' || code === 'ControlRight' || lowerKey === 'control' || lowerKey === 'ctrl')) {
    return true;
  }
  if(parsedShortcut.alt && (code === 'AltLeft' || code === 'AltRight' || lowerKey === 'alt' || lowerKey === 'option')) {
    return true;
  }
  if(parsedShortcut.shift && (code === 'ShiftLeft' || code === 'ShiftRight' || lowerKey === 'shift')) {
    return true;
  }
  if(parsedShortcut.meta && (code === 'MetaLeft' || code === 'MetaRight' || lowerKey === 'meta' || lowerKey === 'os')) {
    return true;
  }
  return false;
}

function safeRead(getter, fallback) {
  try {
    return getter();
  } catch(_err) {
    return fallback;
  }
}

export class PttController {
  constructor(options = {}) {
    this.groupCall = options.groupCall || options.groupCallInstance || null;
    this.prefs = options.userPreferences || userPreferences;
    this.target = options.target !== undefined ?
      options.target :
      (typeof window !== 'undefined' ? window : null);
    this.onTalkingChange = options.onTalkingChange;
    this.onSettingsChange = options.onSettingsChange;
    this.talkingListeners = new Set();
    this.settings = getPushToTalkSettings(this.prefs);
    this.parsedShortcut = parsePttShortcut(this.settings.shortcut);
    this._isTalking = false;
    this.releaseTimer = undefined;
    this.listenersAttached = false;
    this.destroyed = false;
    this.syncInFlight = false;
    this.syncPending = false;

    this.handleKeydown = this.handleKeydown.bind(this);
    this.handleKeyup = this.handleKeyup.bind(this);
    this.handleBlur = this.handleBlur.bind(this);
    this.handleCallState = this.handleCallState.bind(this);

    this.unsubscribePrefs = subscribePushToTalkSettings((nextSettings) => {
      this.applySettings(nextSettings);
    }, this.prefs);

    if(this.groupCall && typeof this.groupCall.addEventListener === 'function') {
      this.groupCall.addEventListener('state', this.handleCallState);
    }

    if(this.settings.enabled) {
      this.attachListeners();
      void this.enforceDefaultMute();
    }
  }

  get isTalking() {
    return this._isTalking;
  }

  getSettings() {
    return {...this.settings};
  }

  updateSettings(patch) {
    if(this.destroyed) {
      return this.getSettings();
    }
    const next = setPushToTalkSettings(patch, this.prefs);
    this.applySettings(next);
    return next;
  }

  subscribeTalking(listener) {
    this.talkingListeners.add(listener);
    return () => {
      this.talkingListeners.delete(listener);
    };
  }

  setTalking(nextTalking) {
    const normalized = Boolean(nextTalking);
    if(this._isTalking === normalized) {
      return;
    }
    this._isTalking = normalized;
    this.onTalkingChange?.(normalized);
    for(const listener of this.talkingListeners) {
      listener(normalized);
    }
  }

  clearReleaseTimer() {
    if(this.releaseTimer !== undefined) {
      clearTimeout(this.releaseTimer);
      this.releaseTimer = undefined;
    }
  }

  attachListeners() {
    if(this.listenersAttached || this.destroyed || !this.target || typeof this.target.addEventListener !== 'function') {
      return;
    }
    this.listenersAttached = true;
    this.target.addEventListener('keydown', this.handleKeydown);
    this.target.addEventListener('keyup', this.handleKeyup);
    this.target.addEventListener('blur', this.handleBlur);
  }

  detachListeners() {
    if(!this.listenersAttached || !this.target || typeof this.target.removeEventListener !== 'function') {
      return;
    }
    this.listenersAttached = false;
    this.target.removeEventListener('keydown', this.handleKeydown);
    this.target.removeEventListener('keyup', this.handleKeyup);
    this.target.removeEventListener('blur', this.handleBlur);
  }

  isCallClosed() {
    if(!this.groupCall) {
      return false;
    }
    return safeRead(() => Boolean(this.groupCall.isClosing || this.groupCall.state === GROUP_CALL_STATE.CLOSED), false);
  }

  canControlCall() {
    if(this.destroyed || !this.groupCall || this.isCallClosed()) {
      return false;
    }
    const state = safeRead(() => this.groupCall.state, undefined);
    if(state === GROUP_CALL_STATE.CONNECTING || state === GROUP_CALL_STATE.MUTED_BY_ADMIN) {
      return false;
    }
    const participant = safeRead(() => this.groupCall.participant, undefined);
    if(participant && !backend.model.call.canParticipantSelfUnmute(participant)) {
      return false;
    }
    return true;
  }

  isCallMuted() {
    return safeRead(() => Boolean(this.groupCall?.isMuted), true);
  }

  isSharingAudio() {
    return safeRead(() => Boolean(this.groupCall?.isSharingAudio), false);
  }

  hasInputStream() {
    return safeRead(() => Boolean(this.groupCall?.streamManager?.inputStream), false);
  }

  applySettings(nextSettings) {
    if(this.destroyed) {
      return;
    }
    const normalized = normalizePttSettings(nextSettings);
    const prev = this.settings;
    const enabledChanged = prev.enabled !== normalized.enabled;
    const shortcutChanged = prev.shortcut !== normalized.shortcut;
    const delayChanged = prev.releaseDelayMs !== normalized.releaseDelayMs;

    this.settings = normalized;
    this.parsedShortcut = parsePttShortcut(normalized.shortcut);

    if(enabledChanged || shortcutChanged || delayChanged) {
      this.onSettingsChange?.({...normalized});
    }

    if(!normalized.enabled) {
      const wasTalking = this._isTalking;
      this.clearReleaseTimer();
      this.detachListeners();
      this.setTalking(false);
      if(wasTalking) {
        void this.syncCallMute(true);
      }
      return;
    }

    if(shortcutChanged && this._isTalking) {
      this.clearReleaseTimer();
      this.setTalking(false);
      void this.syncCallMute(true);
    }

    this.attachListeners();
    if(enabledChanged && !this._isTalking) {
      void this.enforceDefaultMute();
    }
  }

  handleCallState(state) {
    if(this.destroyed) {
      return;
    }
    if(state === GROUP_CALL_STATE.CLOSED) {
      this.destroy();
      return;
    }
    if(state === GROUP_CALL_STATE.MUTED_BY_ADMIN) {
      this.clearReleaseTimer();
      this.setTalking(false);
      return;
    }
    if(this.settings.enabled && state === GROUP_CALL_STATE.UNMUTED && !this._isTalking && !this.syncInFlight) {
      void this.enforceDefaultMute();
    }
  }

  enforceDefaultMute() {
    if(this.destroyed || !this.settings.enabled || this._isTalking || !this.canControlCall()) {
      return Promise.resolve();
    }
    if(!this.isCallMuted()) {
      return this.syncCallMute(true);
    }
    return Promise.resolve();
  }

  handleKeydown(event) {
    if(this.destroyed || !this.settings.enabled || !event || event.repeat || event.defaultPrevented) {
      return;
    }
    if(!matchesPttKeydown(event, this.parsedShortcut)) {
      return;
    }
    if(isEditableTarget(event.target) && !this.parsedShortcut.hasNonShiftModifier) {
      return;
    }
    if(!this.canControlCall()) {
      return;
    }
    event.preventDefault?.();
    this.clearReleaseTimer();
    const wasTalking = this._isTalking;
    this.setTalking(true);
    if(!wasTalking || this.isCallMuted()) {
      void this.syncCallMute();
    }
  }

  handleKeyup(event) {
    if(this.destroyed || !this.settings.enabled || !event || !this._isTalking) {
      return;
    }
    if(!matchesPttKeyup(event, this.parsedShortcut)) {
      return;
    }
    event.preventDefault?.();
    this.scheduleRelease();
  }

  handleBlur() {
    if(this.destroyed || !this._isTalking) {
      return;
    }
    this.finishTalking();
  }

  scheduleRelease() {
    this.clearReleaseTimer();
    const delay = this.settings.releaseDelayMs;
    if(delay <= 0) {
      this.finishTalking();
      return;
    }
    this.releaseTimer = setTimeout(() => {
      this.releaseTimer = undefined;
      this.finishTalking();
    }, delay);
  }

  finishTalking() {
    this.clearReleaseTimer();
    if(!this._isTalking) {
      return;
    }
    this.setTalking(false);
    void this.syncCallMute(true);
  }

  async syncCallMute(forceMuted) {
    if(this.destroyed || !this.groupCall || this.isCallClosed()) {
      return;
    }
    if(this.syncInFlight) {
      this.syncPending = true;
      return;
    }
    this.syncInFlight = true;
    try {
      const desiredMuted = forceMuted !== undefined ? Boolean(forceMuted) : !this._isTalking;
      if(!desiredMuted && !this.isSharingAudio() && typeof this.groupCall.requestAudioSource === 'function') {
        await this.groupCall.requestAudioSource(false);
      }
      if(this.destroyed || this.isCallClosed()) {
        return;
      }
      const latestDesiredMuted = !this.settings.enabled ? Boolean(forceMuted) : !this._isTalking;
      if(this.isCallMuted() !== latestDesiredMuted) {
        if(latestDesiredMuted && typeof this.groupCall.setMuted === 'function' && this.hasInputStream()) {
          this.groupCall.setMuted(true);
        }
        if(typeof this.groupCall.toggleMuted === 'function') {
          await this.groupCall.toggleMuted();
        } else if(typeof this.groupCall.setMuted === 'function') {
          this.groupCall.setMuted(latestDesiredMuted);
        }
      }
    } catch(_err) {
      if(!this.destroyed && this._isTalking && this.isCallMuted()) {
        this.setTalking(false);
      }
    } finally {
      this.syncInFlight = false;
      if(this.syncPending && !this.destroyed && !this.isCallClosed()) {
        this.syncPending = false;
        void this.syncCallMute();
      }
    }
  }

  destroy() {
    if(this.destroyed) {
      return;
    }
    this.destroyed = true;
    this.clearReleaseTimer();
    this.detachListeners();
    if(this.unsubscribePrefs) {
      this.unsubscribePrefs();
      this.unsubscribePrefs = undefined;
    }
    if(this.groupCall && typeof this.groupCall.removeEventListener === 'function') {
      this.groupCall.removeEventListener('state', this.handleCallState);
    }
    this.setTalking(false);
    this.talkingListeners.clear();
    this.groupCall = null;
  }
}

export function createPttController(options) {
  return new PttController(options);
}

export default PttController;
