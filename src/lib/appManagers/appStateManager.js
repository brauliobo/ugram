import rootScope from '@lib/rootScope';
import StateStorage from '@lib/stateStorage';
import setDeepProperty, { splitDeepPath } from '@helpers/object/setDeepProperty';
import MTProtoMessagePort from '@lib/mainWorker/mainMessagePort';
import deferredPromise from '@helpers/cancellablePromise';
import commonStateStorage from '@lib/commonStateStorage';
import callbackify from '@helpers/callbackify';
import isObject from '@helpers/object/isObject';
export default class AppStateManager {
    constructor(accountNumber) {
        this.accountNumber = accountNumber;
        this.state = {};
        this.storage = new StateStorage(accountNumber);
        this.resetStoragesPromise = deferredPromise();
    }
    getState() {
        return Promise.resolve(this.state);
    }
    setByKey(key, value) {
        setDeepProperty(this.state, key, value);
        const first = splitDeepPath(key)[0];
        if (first === 'settings') {
            rootScope.dispatchEvent('settings_updated', { key, value, settings: this.state.settings });
        }
        return this.pushToState(first, this.state[first]);
    }
    pushToState(key, value, direct = true, onlyLocal) {
        if (direct) {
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
