/*
 * Originally from:
 * https://github.com/zhukov/webogram
 * Copyright (C) 2014 Igor Zhukov <igor.beatle@gmail.com>
 * https://github.com/zhukov/webogram/blob/master/LICENSE
 */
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
import noop from '@helpers/noop';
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
const BULK_CACHE_STORES = new Set(['users', 'chats', 'dialogs', 'ugramVault']);
const BULK_WRITE_COALESCE_MS = 500;
const scheduleBulkWrite = (fn) => setTimeout(fn, BULK_WRITE_COALESCE_MS);
/* Storage extends {[name: string]: any} */ /* Storage extends Record<string, any> */
class AppStorage {
    constructor(db, storeName) {
        this.db = db;
        this.storeName = storeName;
        this._save = async () => {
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
                    const storage = await this.getStorage();
                    await storage.save(keys, values);
                    // console.log('setItem: have set', key/* , value */);
                }
                catch (e) {
                    // this.useCS = false;
                    this.saveFailed = true;
                    this.log.error('set error', e, keys, values);
                }
            }
            this.pendingSaves.delete(deferred);
            deferred.resolve();
            if (set.size) {
                this.saveThrottled();
            }
        };
        this._delete = async () => {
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
                    const storage = await this.getStorage();
                    await storage.delete(keys);
                }
                catch (e) {
                    this.log.error('delete error', e, keys);
                }
            }
            deferred.resolve();
            if (set.size) {
                this.deleteThrottled();
            }
        };
        this._get = async () => {
            const keys = Array.from(this.getPromises.keys());
            const storage = await this.getStorage();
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
        };
        this.log = logger(`AS-${db.name}-${storeName}`);
        this.cache = {};
        this.getPromises = new Map();
        this.keysToSet = new Set();
        this.pendingSaves = new Set();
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
        const writeScheduler = IS_WORKER && BULK_CACHE_STORES.has(storeName) ?
            scheduleBulkWrite :
            queueMicrotask;
        this.saveThrottled = throttleWith(writeScheduler, this._save, false);
        this.deleteThrottled = throttleWith(writeScheduler, this._delete, false);
        this.getThrottled = throttleWith(queueMicrotask, this._get, /* THROTTLE_TIME,  */ false);
    }
    async getStorage() {
        if (this.storage)
            return this.storage;
        const isEncryptable = this.isEncryptable ?
            await DeferredIsUsingPasscode.isUsingPasscode() :
            false;
        const storage = this.storage = isEncryptable ?
            EncryptedStorageLayer.getInstance(this.db, this.encryptedStoreName) :
            new IDBStorage(this.db, this.storeName);
        if (storage instanceof EncryptedStorageLayer)
            storage.loadEncrypted();
        return storage;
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
    async get(key, useCache = true) {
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
    }
    async getAll() {
        const storage = await this.getStorage();
        return storage.getAll().catch(() => []);
    }
    async getAllKeys() {
        const storage = await this.getStorage();
        return storage.getAllKeys().catch(() => []);
    }
    async getAllEntries() {
        const storage = await this.getStorage();
        return storage.getAllEntries().catch(() => []);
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
        let scheduledWrite = false;
        for(const key in obj) {
            if(obj.hasOwnProperty(key)) {
                const value = obj[key];
                const isUnchangedPrimitive =
                    this.cache.hasOwnProperty(key) &&
                    (value === null || (typeof value !== 'object' && typeof value !== 'function')) &&
                    Object.is(this.cache[key], value);
                this.setToCache(key, value);
                if(canUseStorage && !isUnchangedPrimitive) {
                    this.keysToSet.add(key);
                    this.keysToDelete.delete(key);
                    scheduledWrite = true;
                }
            }
        }
        if(scheduledWrite) {
            this.pendingSaves.add(this.saveDeferred);
            this.saveThrottled();
        }
        return canUseStorage && scheduledWrite ? this.saveDeferred : Promise.resolve();
    }
    async waitForSaves() {
        await Promise.all(this.pendingSaves);
        return this.useStorage && !this.saveFailed;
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
    async clear(saveLocal = false) {
        if (!saveLocal) {
            for (const i in this.cache) {
                delete this.cache[i];
            }
        }
        try {
            const currentStorage = await this.getStorage();
            await currentStorage.clear();
            this.saveFailed = false;
            if (currentStorage instanceof EncryptedStorageLayer) {
                const otherStorage = new IDBStorage(this.db, this.storeName);
                await otherStorage.clear();
            }
            else if (this.isEncryptable) {
                const otherStorage = EncryptedStorageLayer.getInstance(this.db, this.encryptedStoreName);
                await otherStorage.clear();
            }
        }
        catch (_a) { }
    }
    async unfreezeAsync(callback) {
        const prevFreezed = this.savingFreezed;
        this.savingFreezed = false;
        try {
            await callback();
        }
        catch (err) {
            console.error('unfreezeAsync callback error:', err);
        }
        this.savingFreezed = prevFreezed;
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
    static async freezeSavingAsync(callback) {
        this.STORAGES.forEach((storage) => storage.savingFreezed = true);
        try {
            await callback();
        }
        catch (err) {
            console.error('freezeSavingAsync callback error:', err);
        }
        this.STORAGES.forEach((storage) => storage.savingFreezed = false);
    }
    async toggleEncrypted(shouldEncrypt) {
        if (!this.isEncryptable)
            return;
        const isEncrypted = this.storage instanceof EncryptedStorageLayer;
        if (shouldEncrypt === isEncrypted)
            return;
        const entries = await this.getAllEntries();
        await this.storage.clear();
        if (shouldEncrypt) {
            const storage = this.storage = EncryptedStorageLayer.getInstance(this.db, this.encryptedStoreName);
            const data = Object.fromEntries(entries);
            await storage.loadDecrypted(data);
        }
        else {
            const storage = this.storage = new IDBStorage(this.db, this.storeName);
            const keys = entries.map(entry => entry[0]);
            const values = entries.map(entry => entry[1]);
            await storage.save(keys, values);
        }
    }
    async reEncrypt() {
        if (!(this.storage instanceof EncryptedStorageLayer))
            return;
        await this.storage.reEncrypt();
    }
    static async toggleEncryptedForAll(shouldEncrypt) {
        // this.freezeSaving()
        this.freezeSavingAsync(async () => {
            await Promise.all(this.STORAGES.map((storage) => storage.toggleEncrypted(shouldEncrypt)));
        });
    }
    static async reEncryptEncrypted() {
        this.freezeSavingAsync(async () => {
            await Promise.all(this.STORAGES.map((storage) => storage.reEncrypt()));
        });
    }
}
AppStorage.STORAGES = [];
export default AppStorage;
MOUNT_CLASS_TO && (MOUNT_CLASS_TO.AppStorage = AppStorage);
