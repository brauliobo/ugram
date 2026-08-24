import type {LangPackKey} from '@lib/langPack';
import type {PasscodeActions} from '@lib/passcode/actions';
import type {SetStoreFunction} from 'solid-js/store';
import type {Passkey} from '@layer';
import type {AppSettingsAdapter} from '@/vue/adapters/appSettings';
import {createAdapterLifecycle} from '@/vue/adapters/lifecycle';
import type {RootScopeEventSource} from '@/vue/adapters/rootScope';
import type {UiManagers} from '@/vue/adapters/managers';

export type ShortcutKey = 'Ctrl' | 'Alt' | 'Shift' | 'Meta';

export const shortcutKeys: ShortcutKey[] = ['Ctrl', 'Alt', 'Shift', 'Meta'];

export type PasscodeSettingsState = {
  status: 'loading' | 'ready',
  enabled: boolean,
  autoLockTimeoutMins: number,
  lockShortcutEnabled: boolean,
  lockShortcut: ShortcutKey[]
};

export type PasscodeLockController = {
  getState: () => PasscodeSettingsState,
  subscribe: (listener: (state: PasscodeSettingsState) => void) => () => void,
  load: () => Promise<void>,
  setAutoLockTimeout: (value: number) => Promise<void>,
  setLockShortcutEnabled: (value: boolean) => Promise<void>,
  setLockShortcut: (value: ShortcutKey[]) => Promise<void>,
  dispose: () => void
};

export type PasscodeLockManagers = {
  appStateManager: Pick<UiManagers['appStateManager'], 'getState'>
};

export function createPasscodeLockController(options: {
  managers: PasscodeLockManagers,
  settingsAdapter: AppSettingsAdapter,
  eventSource?: RootScopeEventSource
}): PasscodeLockController {
  const listeners = new Set<(state: PasscodeSettingsState) => void>();
  const lifecycle = createAdapterLifecycle();
  let disposed = false;
  let state: PasscodeSettingsState = {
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

  const applySettings = (settings: any) => {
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

  const load = async() => {
    const loaded = await options.managers.appStateManager.getState();
    if(disposed) return;
    applySettings(loaded?.settings);
  };

  const setValue = async(path: string, value: unknown) => {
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

export function toggleShortcutKey(value: ShortcutKey[], key: ShortcutKey, random = Math.random): ShortcutKey[] {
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

export type PasscodeEnterPasswordPayload = {
  onSubmit: (passcode: string, tab: any, passcodeActions: PasscodeActions) => MaybePromise<void>,
  inputLabel: LangPackKey,
  buttonText: LangPackKey
};

export type PasscodeActionsBridge = {
  ready: Promise<PasscodeActions>,
  dispose: () => void
};

export type PasscodeLockTabBridge = {
  container: HTMLElement,
  close: () => boolean,
  openEnterPassword: (payload: PasscodeEnterPasswordPayload, title?: LangPackKey) => void,
  finishEnterPassword: (tab: any) => void,
  showHint: (title: LangPackKey, tab?: {scrollable: {container: HTMLElement}}) => void,
  getPrivacyTab: () => {scrollable: {container: HTMLElement}}
};

export type PasskeyTabPayload = {
  passkeys: Passkey[],
  setPasskeys: SetStoreFunction<Passkey[]>
};

export type PasskeysManagers = {
  accountManager: Pick<UiManagers['appAccountManager'], 'deletePasskey'>
};
