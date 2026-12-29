import rootScope from '@lib/rootScope';
import StateStorage from '@lib/stateStorage';
import setDeepProperty, {joinDeepPath, splitDeepPath} from '@helpers/object/setDeepProperty';
import MTProtoMessagePort from '@lib/mainWorker/mainMessagePort';
import deferredPromise from '@helpers/cancellablePromise';
import commonStateStorage from '@lib/commonStateStorage';
import callbackify from '@helpers/callbackify';
import isObject from '@helpers/object/isObject';
export default class AppStateManager {
    constructor(accountNumber) {
        this.accountNumber = accountNumber;
        this.state = {};
        this.settingsOverrides = new Map();
        this.storage = new StateStorage(accountNumber);
        this.resetStoragesPromise = deferredPromise();
    }
    getState() {
        return Promise.resolve(this.state);
    }
    applySettingsOverrides(settings) {
        if(!isObject(settings) || !this.settingsOverrides.size) {
            return settings;
        }
        for(const [subPath, overrideValue] of this.settingsOverrides) {
            if(!subPath) {
                if(isObject(overrideValue)) {
                    Object.assign(settings, overrideValue);
                }
            } else {
                setDeepProperty(settings, subPath, overrideValue);
            }
        }
        return settings;
    }
    setByKey(key, value) {
        const parts = splitDeepPath(key);
        const first = parts[0];
        if(first === 'settings' && !isObject(this.state.settings)) {
            const cached = commonStateStorage.getFromCache('settings');
            if(isObject(cached)) {
                this.state.settings = Object.assign({}, cached);
            }
        }
        setDeepProperty(this.state, key, value);
        if(first === 'settings') {
            const subPath = joinDeepPath(...parts.slice(1));
            this.settingsOverrides.set(subPath, value);
            rootScope.dispatchEvent('settings_updated', {key, value, settings: this.state.settings});
        }
        return this.pushToState(first, this.state[first]);
    }
    pushToState(key, value, direct = true, onlyLocal) {
        if(key === 'settings' && isObject(value) && this.settingsOverrides.size) {
            this.applySettingsOverrides(value);
        }
        if(direct) {
            this.state[key] = value;
        }
        return this.setKeyValueToStorage(key, value, onlyLocal);
    }
    updateLocalState(key, value) {
        this.state[key] = value;
        return this.storage.set({
            [key]: value
        }, true);
    }
    setKeyValueToStorage(key, value = this.state[key], onlyLocal) {
        var _a;
        MTProtoMessagePort.getInstance().invokeVoid('mirror', {
            name: 'state',
            key,
            value,
            accountNumber: this.accountNumber
        });
        if (key === 'settings') {
            (_a = this.onSettingsUpdate) === null || _a === void 0 ? void 0 : _a.call(this, value);
            return commonStateStorage.set({
                [key]: value
            }, onlyLocal);
        }
        return this.storage.set({
            [key]: value
        }, onlyLocal);
    }
    getSomethingCached({key, defaultValue, getValue, overwrite} = {}) {
        var _a;
        if(!key) {
            return defaultValue;
        }
        return callbackify((_a = this.state) !== null && _a !== void 0 ? _a : this.getState(), (state) => {
            const cached = state[key];
            const hasValue = isObject(cached) && Object.keys(cached).length;
            const now = Date.now();
            const shouldRefresh = !hasValue || cached.timestamp < (now - 86400e3);
            if((shouldRefresh || overwrite) && typeof getValue === 'function') {
                getValue().then((value) => {
                    this.pushToState(key, {value, timestamp: now});
                });
            }
            if(!hasValue) {
                return defaultValue;
            }
            return cached.value;
        });
    }
}
