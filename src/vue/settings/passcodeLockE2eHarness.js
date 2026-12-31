import {mountVue} from '@/vue';
import PasscodeLockTab from '@components/vueTabs/PasscodeLockTab.vue';
import PasscodeEnterPasswordTab from '@components/vueTabs/PasscodeEnterPasswordTab.vue';
import PasskeysTab from '@components/vueTabs/PasskeysTab.vue';
import {patchE2eBackend} from '@/vue/settings/e2eBackendPatch';

function host(className) {
  const element = document.createElement('div');
  element.className = className;
  document.body.append(element);
  return element;
}

function adapter(settings, log) {
  return {
    getSnapshot: () => settings,
    async setPath(path, value) {
      let target = settings;
      path.slice(0, -1).forEach((key) => target = target[key]);
      target[path.at(-1)] = value;
      log.push(`setting:${path.at(-1)}:${Array.isArray(value) ? value.join('+') : value}`);
    },
    subscribe: () => () => {}
  };
}

function passkey(id) {
  return {
    _: 'passkey',
    id,
    name: `Preview key ${id}`,
    date: 1700000000,
    last_usage_date: 0
  };
}

function createPasskeyController(log) {
  let snapshot = {
    passkeys: [passkey('preview-key')],
    maxPasskeys: 3,
    loading: false,
    loaded: true,
    creating: false,
    deletingIds: new Set(),
    error: undefined
  };
  const listeners = new Set();
  const update = (next) => {
    snapshot = {...snapshot, ...next};
    listeners.forEach((listener) => listener(snapshot));
  };
  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listener(snapshot);
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    load: () => Promise.resolve(),
    async register() {
      log.push('passkey:create');
      const created = passkey('created-key');
      update({passkeys: [created, ...snapshot.passkeys]});
      return created;
    },
    async delete(id) {
      log.push(`passkey:delete:${id}`);
      update({passkeys: snapshot.passkeys.filter((item) => item.id !== id)});
      return true;
    },
    update: (value) => update({passkeys: [value, ...snapshot.passkeys.filter(({id}) => id !== value.id)]}),
    dispose() {
      listeners.clear();
    }
  };
}

export function mountPasscodeLockE2E() {
  const disabledHost = host('passcode-lock-disabled-e2e-host');
  const enabledHost = host('passcode-lock-enabled-e2e-host');
  const enterHost = host('passcode-enter-e2e-host');
  const passkeysHost = host('passkeys-e2e-host');
  const log = [];
  const guards = new Set();
  let enterMount;

  const delay = () => new Promise((resolve) => window.setTimeout(resolve, 80));
  const actions = {
    async enablePasscode() {
      log.push('passcode:enable');
      await delay();
    },
    async changePasscode() {
      log.push('passcode:change');
      await delay();
    },
    async disablePasscode() {
      log.push('passcode:disable');
      await delay();
    }
  };
  const settings = (enabled) => ({passcode: {
    enabled,
    autoLockTimeoutMins: 5,
    lockShortcutEnabled: true,
    lockShortcut: ['Ctrl']
  }});
  const setGuard = (owner) => (guard) => {
    if(guard) guards.add(owner);
    else guards.delete(owner);
  };
  const openEnterPassword = (payload) => {
    enterMount?.unmount();
    const enterTab = {
      payload,
      close: () => {
        enterMount?.unmount();
        enterMount = undefined;
      },
      finishEnterPassword: () => log.push('tab:finish:enter'),
      setConfirmationGuard: setGuard('enter')
    };
    enterMount = mountVue({component: PasscodeEnterPasswordTab, target: enterHost, props: {tab: enterTab}});
  };
  const makeTab = (owner, container) => ({
    container,
    close: () => log.push(`tab:close:${owner}`),
    openEnterPassword,
    showHint: (key) => log.push(`hint:${key}`),
    getPrivacyTab: () => ({scrollable: {container}}),
    setConfirmationGuard: setGuard(owner)
  });
  const disabledSettings = settings(false);
  const enabledSettings = settings(true);
  let stateCallCount = 0;
  const restoreBackend = patchE2eBackend({
    settings: {
      getState: async() => ({settings: stateCallCount++ === 0 ? disabledSettings : enabledSettings})
    }
  });
  let confirmationCount = 0;
  const mounts = [
    mountVue({component: PasscodeLockTab, target: disabledHost, props: {
      actions,
      tab: makeTab('disabled', disabledHost),
      settingsAdapter: adapter(disabledSettings, log)
    }}),
    mountVue({component: PasscodeLockTab, target: enabledHost, props: {
      actions,
      tab: makeTab('enabled', enabledHost),
      settingsAdapter: adapter(enabledSettings, log),
      confirmDisable: async () => {
        log.push('confirm:disable');
        return ++confirmationCount > 1;
      }
    }}),
    mountVue({component: PasskeysTab, target: passkeysHost, props: {
      controller: createPasskeyController(log),
      confirmDelete: async () => log.push('confirm:passkey-delete')
    }})
  ];

  const state = {
    get log() {
      return [...log];
    },
    get guarded() {
      return [...guards];
    },
    destroy() {
      restoreBackend();
      enterMount?.unmount();
      mounts.forEach((mount) => mount.unmount());
      [disabledHost, enabledHost, enterHost, passkeysHost].forEach((element) => element.remove());
      delete window.__passcodeLockVueE2E;
    }
  };
  window.__passcodeLockVueE2E = state;
  return state;
}
