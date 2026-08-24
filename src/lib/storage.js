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
import { MOUNT_CLASS_TO } from '@config/debug';
// import DATABASE_SESSION from "@config/databases/session";
import deferredPromise from '@helpers/cancellablePromise';
import { IS_WORKER } from '@helpers/context';
import throttleWith from '@helpers/schedulers/throttleWith';
// import { WorkerTaskTemplate } from "@types";
import IDBStorage from '@lib/files/idb';
import { logger } from '@lib/logger';
import DeferredIsUsingPasscode from '@lib/passcode/deferredIsUsingPasscode';
import EncryptedStorageLayer from '@lib/encryptedStorageLayer';
function noop() { }
/* export interface LocalStorageProxySetTask extends WorkerTaskTemplate {
  type: 'localStorageProxy',
  payload: {
    type: 'set',
    keys: string[],
    values: any[]
  }
};

export interface LocalStorageProxyDeleteTask extends WorkerTaskTemplate {
  type: 'localStorageProxy',
  payload: {
    type: 'delete',
    keys: string[]
  }
}; */
const THROTTLE_TIME = 16;
/* Storage extends {[name: string]: any} */ /* Storage extends Record<string, any> */
class AppStorage {
    constructor(db, storeName) {
        this.db = db;
        this.storeName = storeName;
        this._save = () => __awaiter(this, void 0, void 0, function* () {
            const deferred = this.saveDeferred;
            this.saveDeferred = deferredPromise();
            const set = this.keysToSet;
            if (set.size) {
                const keys = Array.from(set.values());
                set.clear();
                const values = keys.map((key) => this.cache[key]);
                try {
                    // console.log('setItem: will set', key/* , value */);
                    // await this.cacheStorage.delete(key); // * try to prevent memory leak in Chrome leading to 'Unexpected internal error.'
                    // await this.storage.save(key, new Response(value, {headers: {'Content-Type': 'application/json'}}));
                    /* if(db === DATABASE_SESSION && !('localStorage' in self)) { // * support legacy Webogram's localStorage
                      self.postMessage({
                        type: 'localStorageProxy',
                        payload: {
                          type: 'set',
                          keys,
                          values
                        }
                      } as LocalStorageProxySetTask);
                    } */
                    const storage = yield this.getStorage();
                    storage.save(keys, values);
                    // console.log('setItem: have set', key/* , value */);
                }
                catch (e) {
                    // this.useCS = false;
                    this.log.error('set error', e, keys, values);
                }
            }
            deferred.resolve();
            if (set.size) {
                this.saveThrottled();
            }
        });
        this._delete = () => __awaiter(this, void 0, void 0, function* () {
            const deferred = this.deleteDeferred;
            this.deleteDeferred = deferredPromise();
            const set = this.keysToDelete;
            if (set.size) {
                const keys = Array.from(set.values());
                set.clear();
                try {
                    /* if(db === DATABASE_SESSION && !('localStorage' in self)) { // * support legacy Webogram's localStorage
                      self.postMessage({
                        type: 'localStorageProxy',
                        payload: {
                          type: 'delete',
                          keys
                        }
                      } as LocalStorageProxyDeleteTask);
                    } */
                    const storage = yield this.getStorage();
                    storage.delete(keys);
                }
                catch (e) {
                    this.log.error('delete error', e, keys);
                }
            }
            deferred.resolve();
            if (set.size) {
                this.deleteThrottled();
            }
        });
        this._get = () => __awaiter(this, void 0, void 0, function* () {
            const keys = Array.from(this.getPromises.keys());
            const storage = yield this.getStorage();
            storage.get(keys).then((values) => {
                for (let i = 0, length = keys.length; i < length; ++i) {
                    const key = keys[i];
                    const deferred = this.getPromises.get(key);
                    if (deferred) {
                        // @ts-ignore
                        deferred.resolve(this.cache[key] = values[i]);
                        this.getPromises.delete(key);
                    }
                }
                // console.log('[AS]: get time', keys, performance.now() - perf);
            }, (error) => {
                const ignoreErrors = new Set(['NO_ENTRY_FOUND', 'STORAGE_OFFLINE']);
                if (!ignoreErrors.has(error.type)) {
                    this.useStorage = false;
                    this.log.error('get error', error, keys, this.storeName);
                }
                for (let i = 0, length = keys.length; i < length; ++i) {
                    const key = keys[i];
                    const deferred = this.getPromises.get(key);
                    if (deferred) {
                        // deferred.reject(error);
                        deferred.resolve(undefined);
                        this.getPromises.delete(key);
                    }
                }
            }).finally(() => {
                if (this.getPromises.size) {
                    this.getThrottled();
                }
            });
        });
        this.log = logger(`AS-${db.name}-${storeName}`);
        this.cache = {};
        this.getPromises = new Map();
        this.keysToSet = new Set();
        this.saveDeferred = deferredPromise();
        this.keysToDelete = new Set();
        this.deleteDeferred = deferredPromise();
        const store = db.stores.find(store => store.name === storeName);
        this.isEncryptable = !!(store === null || store === void 0 ? void 0 : store.encryptedName);
        this.encryptedStoreName = store === null || store === void 0 ? void 0 : store.encryptedName;
        if (AppStorage.STORAGES.length) {
            this.useStorage = AppStorage.STORAGES[0].useStorage;
        }
        else {
            this.useStorage = true;
        }
        this.savingFreezed = false;
        AppStorage.STORAGES.push(this);
        this.saveThrottled = throttleWith(queueMicrotask, this._save, /* THROTTLE_TIME,  */ false);
        this.deleteThrottled = throttleWith(queueMicrotask, this._delete, /* THROTTLE_TIME,  */ false);
        this.getThrottled = throttleWith(queueMicrotask, this._get, /* THROTTLE_TIME,  */ false);
    }
    getStorage() {
        return __awaiter(this, void 0, void 0, function* () {
            if (this.storage)
                return this.storage;
            const isEncryptable = this.isEncryptable ?
                yield DeferredIsUsingPasscode.isUsingPasscode() :
                false;
            const storage = this.storage = isEncryptable ?
                EncryptedStorageLayer.getInstance(this.db, this.encryptedStoreName) :
                new IDBStorage(this.db, this.storeName);
            if (storage instanceof EncryptedStorageLayer)
                storage.loadEncrypted();
            return storage;
        });
    }
    isAvailable() {
        return this.useStorage;
    }
    getCache() {
        return this.cache;
    }
    getFromCache(key) {
        return this.cache[key];
    }
    setToCache(key, value) {
        return this.cache[key] = value;
    }
    get(key_1) {
        return __awaiter(this, arguments, void 0, function* (key, useCache = true) {
            if (this.cache.hasOwnProperty(key) && useCache) {
                return this.getFromCache(key);
            }
            else if (this.useStorage) {
                const r = this.getPromises.get(key);
                if (r)
                    return r;
                const p = deferredPromise();
                this.getPromises.set(key, p);
                this.getThrottled();
                return p;
            } /*  else {
              throw 'something went wrong';
            } */
        });
    }
    getAll() {
        return __awaiter(this, void 0, void 0, function* () {
            const storage = yield this.getStorage();
            return storage.getAll().catch(() => []);
        });
    }
    getAllKeys() {
        return __awaiter(this, void 0, void 0, function* () {
            const storage = yield this.getStorage();
            return storage.getAllKeys().catch(() => []);
        });
    }
    getAllEntries() {
        return __awaiter(this, void 0, void 0, function* () {
            const storage = yield this.getStorage();
            return storage.getAllEntries().catch(() => []);
        });
    }
    warnAboutSaving() {
        // TODO: Save data only in worker
        // if(DEBUG && typeof window !== 'undefined' && this.isEncryptable) {
        //   const message = 'Encryptable storages should not be used in a window client, only in the shared worker. This avoids data mismatches when the lock screen feature is activated';
        //   this.log.error(message);
        //   throw new Error(message);
        // }
    }
    set(obj, onlyLocal = false) {
        // console.log('storageSetValue', obj, callback, arguments);
        const canUseStorage = this.useStorage && !onlyLocal && !this.savingFreezed;
        this.warnAboutSaving();
        let setSomething = false;
        for (const key in obj) {
            if (obj.hasOwnProperty(key)) {
                const value = obj[key];
                this.setToCache(key, value);
                // let perf = /* DEBUG */false ? performance.now() : 0;
                // value = JSON.stringify(value);
                // if(perf) {
                //   let elapsedTime = performance.now() - perf;
                //   if(elapsedTime > 10) {
                //     console.warn('LocalStorage set: stringify time by JSON.stringify:', elapsedTime, key);
                //   }
                // }
                /* perf = performance.now();
                value = stringify(value);
                console.log('LocalStorage set: stringify time by own stringify:', performance.now() - perf); */
                if (canUseStorage) {
                    this.keysToSet.add(key);
                    this.keysToDelete.delete(key);
                    this.saveThrottled();
                }
                setSomething = true;
            }
        }
        return canUseStorage && setSomething ? this.saveDeferred : Promise.resolve();
    }
    delete(key, saveLocal = false) {
        /* if(!this.cache.hasOwnProperty(key)) {
          return;
        } */
        this.warnAboutSaving();
        // ! it is needed here
        key = '' + key;
        if (!saveLocal) {
            delete this.cache[key];
        }
        if (this.useStorage) {
            this.keysToSet.delete(key);
            this.keysToDelete.add(key);
            this.deleteThrottled();
        }
        return this.useStorage ? this.deleteDeferred : Promise.resolve();
    }
    clear() {
        return __awaiter(this, arguments, void 0, function* (saveLocal = false) {
            if (!saveLocal) {
                for (const i in this.cache) {
                    delete this.cache[i];
                }
            }
            try {
                const currentStorage = yield this.getStorage();
                yield currentStorage.clear();
                if (currentStorage instanceof EncryptedStorageLayer) {
                    const otherStorage = new IDBStorage(this.db, this.storeName);
                    yield otherStorage.clear();
                }
                else if (this.isEncryptable) {
                    const otherStorage = EncryptedStorageLayer.getInstance(this.db, this.encryptedStoreName);
                    yield otherStorage.clear();
                }
            }
            catch (_a) { }
        });
    }
    unfreezeAsync(callback) {
        return __awaiter(this, void 0, void 0, function* () {
            const prevFreezed = this.savingFreezed;
            this.savingFreezed = false;
            try {
                yield callback();
            }
            catch (err) {
                console.error('unfreezeAsync callback error:', err);
            }
            this.savingFreezed = prevFreezed;
        });
    }
    // public close() { // This closes the whole database, not the store!
    //   return this.getStorage().then(storage => storage.close());
    // }
    static toggleStorage(enabled, clearWrite) {
        return Promise.all(this.STORAGES.map((storage) => {
            storage.useStorage = enabled;
            if (!IS_WORKER || !clearWrite) {
                return;
            }
            if (!enabled) {
                storage.keysToSet.clear();
                storage.keysToDelete.clear();
                storage.getPromises.forEach((deferred) => deferred.resolve(undefined));
                storage.getPromises.clear();
            }
            else {
                return storage.set(storage.cache);
            }
        })).catch(noop);
    }
    static freezeSaving(callback, names) {
        this.STORAGES.forEach((storage) => storage.savingFreezed = true);
        try {
            callback();
        }
        catch (err) {
            console.error('freezeSaving callback error:', err);
        }
        this.STORAGES.forEach((storage) => storage.savingFreezed = false);
    }
    static freezeSavingAsync(callback) {
        return __awaiter(this, void 0, void 0, function* () {
            this.STORAGES.forEach((storage) => storage.savingFreezed = true);
            try {
                yield callback();
            }
            catch (err) {
                console.error('freezeSavingAsync callback error:', err);
            }
            this.STORAGES.forEach((storage) => storage.savingFreezed = false);
        });
    }
    toggleEncrypted(shouldEncrypt) {
        return __awaiter(this, void 0, void 0, function* () {
            if (!this.isEncryptable)
                return;
            const isEncrypted = this.storage instanceof EncryptedStorageLayer;
            if (shouldEncrypt === isEncrypted)
                return;
            const entries = yield this.getAllEntries();
            yield this.storage.clear();
            if (shouldEncrypt) {
                const storage = this.storage = EncryptedStorageLayer.getInstance(this.db, this.encryptedStoreName);
                const data = Object.fromEntries(entries);
                yield storage.loadDecrypted(data);
            }
            else {
                const storage = this.storage = new IDBStorage(this.db, this.storeName);
                const keys = entries.map(entry => entry[0]);
                const values = entries.map(entry => entry[1]);
                yield storage.save(keys, values);
            }
        });
    }
    reEncrypt() {
        return __awaiter(this, void 0, void 0, function* () {
            if (!(this.storage instanceof EncryptedStorageLayer))
                return;
            yield this.storage.reEncrypt();
        });
    }
    static toggleEncryptedForAll(shouldEncrypt) {
        return __awaiter(this, void 0, void 0, function* () {
            // this.freezeSaving()
            this.freezeSavingAsync(() => __awaiter(this, void 0, void 0, function* () {
                yield Promise.all(this.STORAGES.map((storage) => storage.toggleEncrypted(shouldEncrypt)));
            }));
        });
    }
    static reEncryptEncrypted() {
        return __awaiter(this, void 0, void 0, function* () {
            this.freezeSavingAsync(() => __awaiter(this, void 0, void 0, function* () {
                yield Promise.all(this.STORAGES.map((storage) => storage.reEncrypt()));
            }));
        });
    }
}
AppStorage.STORAGES = [];
export default AppStorage;
MOUNT_CLASS_TO && (MOUNT_CLASS_TO.AppStorage = AppStorage);
