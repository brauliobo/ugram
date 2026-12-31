import {createAdapterLifecycle} from '@/vue/adapters/lifecycle';
import backend from '@backend';

export const shortcutKeys = ['Ctrl', 'Alt', 'Shift', 'Meta'];

export class PasscodeMismatchError extends Error {
  constructor() {
    super('Passcodes do not match');
    this.name = 'PasscodeMismatchError';
  }
}

export function createPasscodeLockController(options) {
  const listeners = new Set();
  const lifecycle = createAdapterLifecycle();
  let disposed = false;
  let state = {
    status: 'loading',
    enabled: false,
    autoLockTimeoutMins: 0,
    lockShortcutEnabled: false,
    lockShortcut: []
  };

  const notify = () => {
    if(disposed) return;
    listeners.forEach((listener) => listener(state));
  };

  const applySettings = (settings) => {
    const passcode = settings?.passcode;
    const enabled = !!passcode?.enabled;
    const autoLockTimeoutMins = passcode?.autoLockTimeoutMins || 0;
    const lockShortcutEnabled = !!passcode?.lockShortcutEnabled;
    const lockShortcut = passcode?.lockShortcut || [];
    const sameShortcut = lockShortcut.length === state.lockShortcut.length &&
      lockShortcut.every((key, index) => key === state.lockShortcut[index]);
    if(
      state.status === 'ready' &&
      state.enabled === enabled &&
      state.autoLockTimeoutMins === autoLockTimeoutMins &&
      state.lockShortcutEnabled === lockShortcutEnabled &&
      sameShortcut
    ) {
      return;
    }
    state = {
      ...state,
      status: 'ready',
      enabled,
      autoLockTimeoutMins,
      lockShortcutEnabled,
      lockShortcut
    };
    notify();
  };

  options.settingsAdapter.subscribe(({settings}) => applySettings(settings), lifecycle);

  const load = async() => {
    if(state.status !== 'ready') {
      state = {...state, status: 'loading'};
      notify();
    }
    try {
      const loaded = await backend.settings.getState();
      if(disposed) return;
      applySettings(loaded?.settings);
    } catch{
      if(disposed) return;
      if(state.status !== 'ready') {
        state = {...state, status: 'error'};
        notify();
      }
    }
  };

  const setValue = async (path, value) => {
    await options.settingsAdapter.setPath(['passcode', path], value);
    if(disposed) return;
    applySettings({...options.settingsAdapter.getSnapshot()});
  };

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      listener(state);
      return () => listeners.delete(listener);
    },
    load,
    setAutoLockTimeout: (value) => setValue('autoLockTimeoutMins', value),
    setLockShortcutEnabled: (value) => setValue('lockShortcutEnabled', value),
    setLockShortcut: (value) => setValue('lockShortcut', value),
    dispose() {
      disposed = true;
      lifecycle.dispose();
      listeners.clear();
    }
  };
}

export function toggleShortcutKey(value, key, random = Math.random) {
  if(value.includes(key)) {
    const next = value.filter((item) => item !== key);
    if(!next.length) {
      const alternatives = shortcutKeys.filter((item) => item !== key);
      next.push(alternatives[Math.floor(random() * alternatives.length)]);
    }
    return next;
  }
  return [...value, key];
}
