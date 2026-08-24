var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { mountVue } from '@/vue';
import PasscodeLockTab from '@components/vueTabs/PasscodeLockTab.vue';
import PasscodeEnterPasswordTab from '@components/vueTabs/PasscodeEnterPasswordTab.vue';
import PasskeysTab from '@components/vueTabs/PasskeysTab.vue';
import { createPasscodeActionsBridge } from '@components/vueTabs/passcodeActionsBridge';
function host(className) {
    const element = document.createElement('div');
    element.className = className;
    document.body.append(element);
    return element;
}
function adapter(settings) {
    return {
        getSnapshot: () => settings,
        set: () => __awaiter(this, void 0, void 0, function* () { }),
        setPath: (path, value) => __awaiter(this, void 0, void 0, function* () {
            let target = settings;
            path.slice(0, -1).forEach((key) => target = target[key]);
            target[path[path.length - 1]] = value;
        }),
        subscribe: () => () => { }
    };
}
function passkey(id) {
    return {
        _: 'passkey',
        id,
        name: 'Preview key',
        date: 1700000000,
        last_usage_date: 0
    };
}
export function mountPasscodeLockE2E() {
    const disabledHost = host('passcode-lock-disabled-e2e-host');
    const enabledHost = host('passcode-lock-enabled-e2e-host');
    const enterHost = host('passcode-enter-e2e-host');
    const passkeysHost = host('passkeys-e2e-host');
    const settings = (enabled) => ({ passcode: {
            enabled,
            autoLockTimeoutMins: 5,
            lockShortcutEnabled: true,
            lockShortcut: ['Ctrl']
        } });
    const makeTab = (container) => ({
        container,
        close: () => true,
        openEnterPassword: () => { },
        finishEnterPassword: () => { },
        showHint: () => { },
        getPrivacyTab: () => ({ scrollable: { container } })
    });
    const enterTab = {
        payload: {
            inputLabel: 'PasscodeLock.EnterAPasscode',
            buttonText: 'PasscodeLock.Next',
            onSubmit: () => __awaiter(this, void 0, void 0, function* () { })
        }
    };
    const passkeyPayload = {
        passkeys: [passkey('preview-key')],
        setPasskeys(update) {
            passkeyPayload.passkeys = typeof update === 'function' ? update(passkeyPayload.passkeys) : update;
        }
    };
    const managers = {
        appStateManager: { getState: () => __awaiter(this, void 0, void 0, function* () { return ({ settings: settings(false) }); }) },
        accountManager: { deletePasskey: () => __awaiter(this, void 0, void 0, function* () { return true; }) }
    };
    const bridge = createPasscodeActionsBridge();
    const mounts = [
        mountVue({ component: PasscodeLockTab, target: disabledHost, props: {
                tab: makeTab(disabledHost),
                passcodeActions: bridge,
                managers,
                settingsAdapter: adapter(settings(false))
            } }),
        mountVue({ component: PasscodeLockTab, target: enabledHost, props: {
                tab: makeTab(enabledHost),
                passcodeActions: bridge,
                managers: { appStateManager: { getState: () => __awaiter(this, void 0, void 0, function* () { return ({ settings: settings(true) }); }) } },
                settingsAdapter: adapter(settings(true))
            } }),
        mountVue({ component: PasscodeEnterPasswordTab, target: enterHost, props: {
                tab: enterTab,
                passcodeActions: bridge
            } }),
        mountVue({ component: PasskeysTab, target: passkeysHost, props: {
                payload: passkeyPayload,
                managers,
                maxPasskeys: 3
            } })
    ];
    const state = {
        destroy() {
            mounts.forEach((mount) => mount.unmount());
            [disabledHost, enabledHost, enterHost, passkeysHost].forEach((element) => element.remove());
            delete window.__passcodeLockVueE2E;
        }
    };
    window.__passcodeLockVueE2E = state;
    return state;
}
