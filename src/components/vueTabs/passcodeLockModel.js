var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { createAdapterLifecycle } from '@/vue/adapters/lifecycle';
export const shortcutKeys = ['Ctrl', 'Alt', 'Shift', 'Meta'];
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
        if (disposed)
            return;
        listeners.forEach((listener) => listener(state));
    };
    const applySettings = (settings) => {
        const passcode = settings === null || settings === void 0 ? void 0 : settings.passcode;
        state = Object.assign(Object.assign({}, state), { status: 'ready', enabled: !!(passcode === null || passcode === void 0 ? void 0 : passcode.enabled), autoLockTimeoutMins: (passcode === null || passcode === void 0 ? void 0 : passcode.autoLockTimeoutMins) || 0, lockShortcutEnabled: !!(passcode === null || passcode === void 0 ? void 0 : passcode.lockShortcutEnabled), lockShortcut: (passcode === null || passcode === void 0 ? void 0 : passcode.lockShortcut) || [] });
        notify();
    };
    options.settingsAdapter.subscribe(({ settings }) => applySettings(settings), lifecycle);
    const load = () => __awaiter(this, void 0, void 0, function* () {
        const loaded = yield options.managers.appStateManager.getState();
        if (disposed)
            return;
        applySettings(loaded === null || loaded === void 0 ? void 0 : loaded.settings);
    });
    const setValue = (path, value) => __awaiter(this, void 0, void 0, function* () {
        yield options.settingsAdapter.setPath(['passcode', path], value);
        if (disposed)
            return;
        applySettings(Object.assign({}, options.settingsAdapter.getSnapshot()));
    });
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
    if (value.includes(key)) {
        const next = value.filter((item) => item !== key);
        if (!next.length) {
            const alternatives = shortcutKeys.filter((item) => item !== key);
            next.push(alternatives[Math.floor(random() * alternatives.length)]);
        }
        return next;
    }
    return [...value, key];
}
