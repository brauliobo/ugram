/*
 * Originally from:
 * https://github.com/zhukov/webogram
 * Copyright (C) 2014 Igor Zhukov <igor.beatle@gmail.com>
 * https://github.com/zhukov/webogram/blob/master/LICENSE
 */
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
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
    getEncryptedStorage() {
        return __awaiter(this, void 0, void 0, function* () {
            if (this.encryptedStorage)
                return this.encryptedStorage;
            this.encryptedStorage = EncryptedStorageLayer.getInstance(LocalStorageController.ENCRYPTION_DB, LocalStorageController.ENCRYPTION_DB_STORE_NAME);
            this.encryptedStorage.loadEncrypted();
            return this.encryptedStorage;
        });
    }
    shouldUseEncryptableStorage(key) {
        return __awaiter(this, void 0, void 0, function* () {
            const isEncryptable = this.encryptableKeys.has(key);
            if (isEncryptable === false)
                return false;
            return DeferredIsUsingPasscode.isUsingPasscode();
        });
    }
    localStorageProxy(type, ...args) {
        return __awaiter(this, void 0, void 0, function* () {
            if (IS_WORKER) {
                const port = MTProtoMessagePort.getInstance();
                return port.invoke('localStorageProxy', { type, args });
            }
            args = Array.prototype.slice.call(args);
            // @ts-ignore
            return this.storage[type].apply(this.storage, args);
        });
    }
    encryptedStorageProxy(type, ...args) {
        return __awaiter(this, void 0, void 0, function* () {
            if (!IS_WORKER) {
                const port = MTProtoMessagePort.getMasterInstance();
                return port.invoke('localStorageEncryptedProxy', { type, args });
            }
            const encryptedStorage = yield this.getEncryptedStorage();
            // @ts-ignore
            return encryptedStorage[type](...args);
        });
    }
    waitEncryptionToFinish() {
        return __awaiter(this, void 0, void 0, function* () {
            if (this.encryptionDeferred)
                yield this.encryptionDeferred;
        });
    }
    get(key, useCache) {
        return __awaiter(this, void 0, void 0, function* () {
            yield this.waitEncryptionToFinish();
            if (yield this.shouldUseEncryptableStorage(key)) {
                const result = yield this.encryptedStorageProxy('get', [key]); // uses cache by default
                return result[0];
            }
            return this.localStorageProxy('get', key, useCache);
        });
    }
    set(obj) {
        return __awaiter(this, void 0, void 0, function* () {
            yield this.waitEncryptionToFinish();
            obj = Object.assign({}, obj);
            const encryptableKeys = Object.keys(obj).filter(key => this.encryptableKeys.has(key));
            if (encryptableKeys.length && (yield this.shouldUseEncryptableStorage(encryptableKeys[0]))) {
                const values = encryptableKeys.map((key) => obj[key]);
                yield this.encryptedStorageProxy('save', encryptableKeys, values);
                encryptableKeys.forEach((key) => {
                    delete obj[key];
                });
            }
            if (Object.keys(obj).length) {
                return this.localStorageProxy('set', obj);
            }
        });
    }
    delete(key) {
        return __awaiter(this, void 0, void 0, function* () {
            yield this.waitEncryptionToFinish();
            if (yield this.shouldUseEncryptableStorage(key)) {
                return this.encryptedStorageProxy('delete', key);
            }
            return this.localStorageProxy('delete', key);
        });
    }
    toggleStorage(enabled, clearWrite) {
        return this.localStorageProxy('toggleStorage', enabled, clearWrite);
    }
    warnAboutEncrypting(methodName) {
        if (IS_WORKER)
            return false;
        this.log.warn(`${methodName} should not be called in a window client, call it only in the MTProto worker`);
        return true;
    }
    encryptEncryptable() {
        return __awaiter(this, void 0, void 0, function* () {
            var _a;
            if (this.warnAboutEncrypting('encryptEncryptable'))
                return;
            this.encryptionDeferred = deferredPromise();
            const encryptableKeys = Array.from(this.encryptableKeys.values());
            const values = yield Promise.all(encryptableKeys.map((key) => this.localStorageProxy('get', key)));
            const filteredEntries = encryptableKeys
                /*                    */ .map((key, idx) => [key, values[idx]])
                /*                    */ .filter((entry) => entry[1]);
            const data = Object.fromEntries(filteredEntries);
            this.encryptedStorage = EncryptedStorageLayer.getInstance(LocalStorageController.ENCRYPTION_DB, LocalStorageController.ENCRYPTION_DB_STORE_NAME);
            yield this.encryptedStorage.loadDecrypted(data);
            // Let window clients have the values in cache while we delete them, they might not have the values yet tho
            yield Promise.all(filteredEntries.map(([key]) => this.localStorageProxy('set', key, /* onlyLocal = */ true)));
            yield Promise.all(filteredEntries.map(([key]) => this.localStorageProxy('delete', key)));
            (_a = this.encryptionDeferred) === null || _a === void 0 ? void 0 : _a.resolve();
            this.encryptionDeferred = undefined;
        });
    }
    reEncryptEncryptable() {
        return __awaiter(this, void 0, void 0, function* () {
            var _a;
            if (this.warnAboutEncrypting('reEncryptEncryptable'))
                return;
            this.encryptionDeferred = deferredPromise();
            const encryptedStorage = yield this.getEncryptedStorage();
            yield encryptedStorage.reEncrypt();
            (_a = this.encryptionDeferred) === null || _a === void 0 ? void 0 : _a.resolve();
            this.encryptionDeferred = undefined;
        });
    }
    decryptEncryptable() {
        return __awaiter(this, void 0, void 0, function* () {
            var _a;
            if (this.warnAboutEncrypting('decryptEncryptable'))
                return;
            this.encryptionDeferred = deferredPromise();
            const encryptedStorage = yield this.getEncryptedStorage();
            const entries = yield encryptedStorage.getAllEntries();
            const filteredEntries = entries.filter((entry) => this.encryptableKeys.has(entry[0])); // just in case
            const data = Object.fromEntries(filteredEntries);
            yield this.localStorageProxy('set', data);
            yield encryptedStorage.clear();
            (_a = this.encryptionDeferred) === null || _a === void 0 ? void 0 : _a.resolve();
            this.encryptionDeferred = undefined;
        });
    }
}
LocalStorageController.STORAGES = [];
LocalStorageController.ENCRYPTION_DB = getCommonDatabaseState();
LocalStorageController.ENCRYPTION_DB_STORE_NAME = 'localStorage__encrypted';
export default LocalStorageController;
