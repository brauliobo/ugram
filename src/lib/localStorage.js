/*
 * Originally from:
 * https://github.com/zhukov/webogram
 * Copyright (C) 2014 Igor Zhukov <igor.beatle@gmail.com>
 * https://github.com/zhukov/webogram/blob/master/LICENSE
 */
import { getCommonDatabaseState } from '@config/databases/state';
import Modes from '@config/modes';
import deferredPromise from '@helpers/cancellablePromise';
import { IS_WORKER } from '@helpers/context';
import makeError from '@helpers/makeError';
import EncryptedStorageLayer from '@lib/encryptedStorageLayer';
import { logger } from '@lib/logger';
import MTProtoMessagePort from '@lib/mainWorker/mainMessagePort';
import DeferredIsUsingPasscode from '@lib/passcode/deferredIsUsingPasscode';
class LocalStorage {
    constructor() {
        this.prefix = '';
        this.cache = {};
        this.useStorage = true;
        if (Modes.test) {
            this.prefix = 't_';
        }
    }
    get(key, useCache = true) {
        if (this.cache.hasOwnProperty(key) && useCache) {
            return this.cache[key];
        }
        else if (this.useStorage) {
            let value;
            try {
                value = localStorage.getItem(this.prefix + key);
            }
            catch (err) {
                this.useStorage = false;
                throw makeError('STORAGE_OFFLINE');
            }
            if (value !== null) {
                try {
                    value = JSON.parse(value);
                }
                catch (err) {
                    // console.error(err);
                }
            }
            else {
                value = undefined;
            }
            return value;
        }
        else {
            throw makeError('STORAGE_OFFLINE');
        }
    }
    set(obj, onlyLocal = false) {
        let lastError;
        for (const key in obj) {
            if (obj.hasOwnProperty(key)) {
                const value = obj[key];
                this.cache[key] = value;
                if (!onlyLocal) {
                    try {
                        if (!this.useStorage) {
                            throw makeError('STORAGE_OFFLINE');
                        }
                        const stringified = JSON.stringify(value);
                        localStorage.setItem(this.prefix + key, stringified);
                    }
                    catch (err) {
                        this.useStorage = false;
                        lastError = err;
                    }
                }
            }
        }
        if (lastError) {
            throw lastError;
        }
    }
    delete(key, saveLocal = false) {
        // ! it is needed here
        key = '' + key;
        if (!saveLocal) {
            delete this.cache[key];
        }
        // if(this.useStorage) {
        try {
            localStorage.removeItem(this.prefix + key);
        }
        catch (err) {
        }
        // }
    }
    clear(preserveKeys = []) {
        try {
            const obj = {};
            if (preserveKeys === null || preserveKeys === void 0 ? void 0 : preserveKeys.length) {
                preserveKeys.forEach((key) => {
                    const value = this.get(key);
                    if (value !== undefined) {
                        obj[key] = value;
                    }
                });
            }
            localStorage.clear();
            if (preserveKeys === null || preserveKeys === void 0 ? void 0 : preserveKeys.length) {
                this.set(obj);
            }
        }
        catch (err) {
        }
    }
    toggleStorage(enabled, clearWrite) {
        this.useStorage = enabled;
        if (!clearWrite) {
            return;
        }
        if (enabled) {
            return this.set(this.cache);
        }
    }
}
;
;
class LocalStorageController {
    constructor(encryptableKeys = []) {
        this.log = logger('[local-storage-controller]');
        LocalStorageController.STORAGES.push(this);
        this.encryptableKeys = new Set(encryptableKeys);
        if (!IS_WORKER) {
            this.storage = new LocalStorage();
        }
    }
    async getEncryptedStorage() {
        if (this.encryptedStorage)
            return this.encryptedStorage;
        this.encryptedStorage = EncryptedStorageLayer.getInstance(LocalStorageController.ENCRYPTION_DB, LocalStorageController.ENCRYPTION_DB_STORE_NAME);
        this.encryptedStorage.loadEncrypted();
        return this.encryptedStorage;
    }
    async shouldUseEncryptableStorage(key) {
        const isEncryptable = this.encryptableKeys.has(key);
        if (isEncryptable === false)
            return false;
        return DeferredIsUsingPasscode.isUsingPasscode();
    }
    async localStorageProxy(type, ...args) {
        if (IS_WORKER) {
            const port = MTProtoMessagePort.getInstance();
            return port.invoke('localStorageProxy', { type, args });
        }
        args = Array.prototype.slice.call(args);
        // @ts-ignore
        return this.storage[type].apply(this.storage, args);
    }
    async runEncryptedStorage(type, ...args) {
        const encryptedStorage = await this.getEncryptedStorage();
        // @ts-ignore
        return encryptedStorage[type](...args);
    }
    async encryptedStorageProxy(type, ...args) {
        if (!IS_WORKER && !MTProtoMessagePort.getNonMasterInstance()) {
            const port = MTProtoMessagePort.getMasterInstance();
            return port.invoke('localStorageEncryptedProxy', { type, args });
        }
        return this.runEncryptedStorage(type, ...args);
    }
    async waitEncryptionToFinish() {
        if (this.encryptionDeferred)
            await this.encryptionDeferred;
    }
    async get(key, useCache) {
        await this.waitEncryptionToFinish();
        if (await this.shouldUseEncryptableStorage(key)) {
            const result = await this.encryptedStorageProxy('get', [key]); // uses cache by default
            return result[0];
        }
        return this.localStorageProxy('get', key, useCache);
    }
    async set(obj) {
        await this.waitEncryptionToFinish();
        obj = Object.assign({}, obj);
        const encryptableKeys = Object.keys(obj).filter(key => this.encryptableKeys.has(key));
        if (encryptableKeys.length && (await this.shouldUseEncryptableStorage(encryptableKeys[0]))) {
            const values = encryptableKeys.map((key) => obj[key]);
            await this.encryptedStorageProxy('save', encryptableKeys, values);
            encryptableKeys.forEach((key) => {
                delete obj[key];
            });
        }
        if (Object.keys(obj).length) {
            return this.localStorageProxy('set', obj);
        }
    }
    async delete(key) {
        await this.waitEncryptionToFinish();
        if (await this.shouldUseEncryptableStorage(key)) {
            return this.encryptedStorageProxy('delete', key);
        }
        return this.localStorageProxy('delete', key);
    }
    toggleStorage(enabled, clearWrite) {
        return this.localStorageProxy('toggleStorage', enabled, clearWrite);
    }
    warnAboutEncrypting(methodName) {
        if (IS_WORKER || MTProtoMessagePort.getNonMasterInstance())
            return false;
        this.log.warn(`${methodName} should not be called in a window client, call it only in the MTProto worker`);
        return true;
    }
    async encryptEncryptable() {
        var _a;
        if (this.warnAboutEncrypting('encryptEncryptable'))
            return;
        this.encryptionDeferred = deferredPromise();
        const encryptableKeys = Array.from(this.encryptableKeys.values());
        const values = await Promise.all(encryptableKeys.map((key) => this.localStorageProxy('get', key)));
        const filteredEntries = encryptableKeys
            /*                    */ .map((key, idx) => [key, values[idx]])
            /*                    */ .filter((entry) => entry[1]);
        const data = Object.fromEntries(filteredEntries);
        this.encryptedStorage = EncryptedStorageLayer.getInstance(LocalStorageController.ENCRYPTION_DB, LocalStorageController.ENCRYPTION_DB_STORE_NAME);
        await this.encryptedStorage.loadDecrypted(data);
        // Let window clients have the values in cache while we delete them, they might not have the values yet tho
        await Promise.all(filteredEntries.map(([key, value]) => this.localStorageProxy('set', {[key]: value}, /* onlyLocal = */ true)));
        await Promise.all(filteredEntries.map(([key]) => this.localStorageProxy('delete', key)));
        (_a = this.encryptionDeferred) === null || _a === void 0 ? void 0 : _a.resolve();
        this.encryptionDeferred = undefined;
    }
    async reEncryptEncryptable() {
        var _a;
        if (this.warnAboutEncrypting('reEncryptEncryptable'))
            return;
        this.encryptionDeferred = deferredPromise();
        const encryptedStorage = await this.getEncryptedStorage();
        await encryptedStorage.reEncrypt();
        (_a = this.encryptionDeferred) === null || _a === void 0 ? void 0 : _a.resolve();
        this.encryptionDeferred = undefined;
    }
    async decryptEncryptable() {
        var _a;
        if (this.warnAboutEncrypting('decryptEncryptable'))
            return;
        this.encryptionDeferred = deferredPromise();
        const encryptedStorage = await this.getEncryptedStorage();
        const entries = await encryptedStorage.getAllEntries();
        const filteredEntries = entries.filter((entry) => this.encryptableKeys.has(entry[0])); // just in case
        const data = Object.fromEntries(filteredEntries);
        await this.localStorageProxy('set', data);
        await encryptedStorage.clear();
        (_a = this.encryptionDeferred) === null || _a === void 0 ? void 0 : _a.resolve();
        this.encryptionDeferred = undefined;
    }
}
LocalStorageController.STORAGES = [];
LocalStorageController.ENCRYPTION_DB = getCommonDatabaseState();
LocalStorageController.ENCRYPTION_DB_STORE_NAME = 'localStorage__encrypted';
export default LocalStorageController;
