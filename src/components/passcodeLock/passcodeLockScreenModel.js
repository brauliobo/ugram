export const MAX_PASSCODE_ATTEMPTS = 5;
export const PASSCODE_ATTEMPT_TIMEOUT_MS = 60_000;

export function createPasscodeLockScreenController(options) {
  const listeners = new Set();
  let attempts = 0;
  let disposed = false;
  let state = {
    passcode: '',
    submitting: false,
    error: undefined,
    totalAccounts: 1,
    logoutOpen: false
  };

  const notify = () => {
    if(disposed) return;
    listeners.forEach((listener) => listener(state));
  };

  const update = (patch) => {
    state = {...state, ...patch};
    notify();
  };

  const getAttemptSettings = async() => {
    const settings = structuredClone(await options.storage.get('settings', false) || {});
    settings.passcode ||= {};
    return settings;
  };

  const canAttempt = async() => {
    const settings = await getAttemptSettings();
    const retryAt = settings.passcode.canAttemptAgainOn;
    if(!retryAt) return true;
    if(retryAt > options.now()) return false;
    attempts = 0;
    settings.passcode.canAttemptAgainOn = null;
    await options.storage.set({settings});
    return true;
  };

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      listener(state);
      return () => listeners.delete(listener);
    },
    async load() {
      const totalAccounts = await options.getTotalAccounts();
      if(!disposed) update({totalAccounts});
    },
    setPasscode(passcode) {
      if(disposed) return;
      update({passcode, error: undefined});
      options.onInput?.();
    },
    setLogoutOpen(logoutOpen) {
      update({logoutOpen});
    },
    async submit() {
      if(disposed || state.submitting || !state.passcode) return false;
      update({submitting: true, error: undefined});
      try {
        if(!await canAttempt()) {
          update({error: 'PasscodeLock.TooManyAttempts'});
          return false;
        }
        if(await options.actions.isMyPasscode(state.passcode)) {
          const passcode = state.passcode;
          await options.actions.unlockWithPasscode(passcode);
          if(!disposed) {
            update({passcode: ''});
            options.onUnlock();
          }
          return true;
        }
        attempts++;
        if(attempts > MAX_PASSCODE_ATTEMPTS) {
          const settings = await getAttemptSettings();
          settings.passcode.canAttemptAgainOn = options.now() + PASSCODE_ATTEMPT_TIMEOUT_MS;
          await options.storage.set({settings});
          update({error: 'PasscodeLock.TooManyAttempts'});
        } else {
          update({error: 'PasscodeLock.WrongPasscode'});
        }
        return false;
      } catch(error) {
        update({error: 'Error.AnError'});
        return false;
      } finally {
        if(!disposed) update({submitting: false});
      }
    },
    dispose() {
      if(disposed) return;
      disposed = true;
      state = {...state, passcode: ''};
      listeners.clear();
    }
  };
}
