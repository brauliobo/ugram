import {createAdapterLifecycle} from '@/vue/adapters/lifecycle';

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
    state = {
      ...state,
      status: 'ready',
      enabled: !!passcode?.enabled,
      autoLockTimeoutMins: passcode?.autoLockTimeoutMins || 0,
      lockShortcutEnabled: !!passcode?.lockShortcutEnabled,
      lockShortcut: passcode?.lockShortcut || []
    };
    notify();
  };

  options.settingsAdapter.subscribe(({settings}) => applySettings(settings), lifecycle);

  const load = async () => {
    state = {...state, status: 'loading'};
    notify();
    try {
      const loaded = await options.managers.appStateManager.getState();
      if(disposed) return;
      applySettings(loaded?.settings);
    } catch(error) {
      if(disposed) return;
      state = {...state, status: 'error'};
      notify();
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
