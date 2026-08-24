import type {Passkey} from '@layer';
import {mountVue, type VueMountHandle} from '@/vue';
import PasscodeLockTab from '@components/vueTabs/PasscodeLockTab.vue';
import PasscodeEnterPasswordTab from '@components/vueTabs/PasscodeEnterPasswordTab.vue';
import PasskeysTab from '@components/vueTabs/PasskeysTab.vue';

function host(className: string) {
  const element = document.createElement('div');
  element.className = className;
  document.body.append(element);
  return element;
}

function adapter(settings: any) {
  return {
    getSnapshot: () => settings,
    set: async() => {},
    setPath: async(path: readonly string[], value: unknown) => {
      let target = settings;
      path.slice(0, -1).forEach((key) => target = target[key]);
      target[path[path.length - 1]] = value;
    },
    subscribe: () => () => {}
  };
}

function passkey(id: string): Passkey {
  return {
    _: 'passkey',
    id,
    name: 'Preview key',
    date: 1700000000,
    last_usage_date: 0
  } as Passkey;
}

export function mountPasscodeLockE2E() {
  const disabledHost = host('passcode-lock-disabled-e2e-host');
  const enabledHost = host('passcode-lock-enabled-e2e-host');
  const enterHost = host('passcode-enter-e2e-host');
  const passkeysHost = host('passkeys-e2e-host');
  const actions = {
    enablePasscode: async() => {},
    disablePasscode: async() => {},
    changePasscode: async() => {},
    isMyPasscode: async() => true,
    unlockWithPasscode: async() => {}
  };
  const settings = (enabled: boolean) => ({passcode: {
    enabled,
    autoLockTimeoutMins: 5,
    lockShortcutEnabled: true,
    lockShortcut: ['Ctrl']
  }});
  const makeTab = (container: HTMLElement) => ({
    container,
    close: () => true,
    openEnterPassword: () => {},
    finishEnterPassword: () => {},
    showHint: () => {},
    getPrivacyTab: () => ({scrollable: {container}})
  });
  const enterTab = {
    payload: {
      inputLabel: 'PasscodeLock.EnterAPasscode',
      buttonText: 'PasscodeLock.Next',
      onSubmit: async() => {}
    }
  };
  const passkeyPayload: any = {
    passkeys: [passkey('preview-key')],
    setPasskeys(update: any) {
      passkeyPayload.passkeys = typeof update === 'function' ? update(passkeyPayload.passkeys) : update;
    }
  };
  const managers = {
    appStateManager: {getState: async() => ({settings: settings(false)})},
    accountManager: {deletePasskey: async() => true}
  };
  const bridge = {ready: Promise.resolve(actions), dispose: () => {}};
  const mounts: VueMountHandle[] = [
    mountVue({component: PasscodeLockTab, target: disabledHost, props: {
      tab: makeTab(disabledHost),
      passcodeActions: bridge,
      managers,
      settingsAdapter: adapter(settings(false))
    }}),
    mountVue({component: PasscodeLockTab, target: enabledHost, props: {
      tab: makeTab(enabledHost),
      passcodeActions: bridge,
      managers: {appStateManager: {getState: async() => ({settings: settings(true)})}},
      settingsAdapter: adapter(settings(true))
    }}),
    mountVue({component: PasscodeEnterPasswordTab, target: enterHost, props: {
      tab: enterTab,
      passcodeActions: bridge
    }}),
    mountVue({component: PasskeysTab, target: passkeysHost, props: {
      payload: passkeyPayload,
      managers,
      maxPasskeys: 3
    }})
  ];
  const state = {
    destroy() {
      mounts.forEach((mount) => mount.unmount());
      [disabledHost, enabledHost, enterHost, passkeysHost].forEach((element) => element.remove());
      delete (window as any).__passcodeLockVueE2E;
    }
  };
  (window as any).__passcodeLockVueE2E = state;
  return state;
}

