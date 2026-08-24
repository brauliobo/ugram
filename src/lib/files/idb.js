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
import Modes from '@config/modes';
import makeError from '@helpers/makeError';
import safeAssign from '@helpers/object/safeAssign';
import { logger } from '@lib/logger';
const DEBUG = false;
export class IDB {
    constructor(db) {
        safeAssign(this, db);
        if (Modes.test) {
            this.name += '_test';
        }
        this.storageIsAvailable = true;
        this.log = logger(['IDB', db.name].join('-'));
        this.log('constructor');
        this.openDatabase(true);
        IDB.INSTANCES.push(this);
    }
    isAvailable() {
        return this.storageIsAvailable;
    }
    openDatabase(createNew = false) {
        if (this.openDbPromise && !createNew) {
            return this.openDbPromise;
        }
        const createIndexes = (os, store) => {
            var _a;
            const indexNames = Array.from(os.indexNames);
            for (const indexName of indexNames) {
                os.deleteIndex(indexName);
            }
            if (!((_a = store.indexes) === null || _a === void 0 ? void 0 : _a.length)) {
                return;
            }
            for (const index of store.indexes) {
                if (os.indexNames.contains(index.indexName)) {
                    continue;
                }
                os.createIndex(index.indexName, index.keyPath, index.objectParameters);
            }
        };
        const createObjectStore = (db, store) => {
            const os = db.createObjectStore(store.name);
            createIndexes(os, store);
        };
        try {
            var request = indexedDB.open(this.name, this.version);
            if (!request) {
                return Promise.reject();
            }
        }
        catch (error) {
            this.log.error('error opening db', error.message);
            this.storageIsAvailable = false;
            return Promise.reject(error);
        }
        let finished = false;
        setTimeout(() => {
            if (!finished) {
                request.onerror(makeError('IDB_CREATE_TIMEOUT'));
            }
        }, 3000);
        return this.openDbPromise = new Promise((resolve, reject) => {
            request.onsuccess = (event) => {
                finished = true;
                const db = request.result;
                let calledNew = false;
                this.log('Opened');
                db.onerror = (error) => {
                    this.storageIsAvailable = false;
                    this.log.error('Error creating/accessing IndexedDB database', error);
                    reject(error);
                };
                db.onclose = (e) => {
                    this.log.error('closed:', e);
                    !calledNew && this.openDatabase();
                };
                db.onabort = (e) => {
                    this.log.error('abort:', e);
                    const transaction = e.target;
                    this.openDatabase(calledNew = true);
                    if (transaction.onerror) {
                        transaction.onerror(e);
                    }
                    db.close();
                };
                db.onversionchange = (e) => {
                    this.log.error('onversionchange, lol?');
                };
                resolve(this.db = db);
            };
            request.onerror = (event) => {
                finished = true;
                this.storageIsAvailable = false;
                this.log.error('Error creating/accessing IndexedDB database', event);
                reject(event);
            };
            request.onupgradeneeded = (event) => {
                finished = true;
                this.log.warn('performing idb upgrade from', event.oldVersion, 'to', event.newVersion);
                const target = event.target;
                const db = target.result;
                this.stores.forEach((store) => {
                    /* if(db.objectStoreNames.contains(store.name)) {
                      //if(event.oldVersion === 1) {
                        db.deleteObjectStore(store.name);
                      //}
                    } */
                    if (!db.objectStoreNames.contains(store.name)) {
                        createObjectStore(db, store);
                    }
                    else {
                        const txn = target.transaction;
                        const os = txn.objectStore(store.name);
                        createIndexes(os, store);
                    }
                    if (store.encryptedName && !db.objectStoreNames.contains(store.encryptedName)) {
                        db.createObjectStore(store.encryptedName);
                    }
                });
            };
        }).then((db) => this.openDbPromise = db);
    }
    // * can't return promise here since some connections can be opened in other threads and it won't resolve
    closeDatabase() {
        return __awaiter(this, void 0, void 0, function* () {
            if (!this.db) {
                return;
            }
            // * overwrite handler to prevent reopening
            this.db.onclose = () => { };
            this.db.close();
        });
    }
    static create(db) {
        var _a;
        return (_a = this.INSTANCES.find((instance) => instance.name === db.name)) !== null && _a !== void 0 ? _a : new IDB(db);
    }
    static closeDatabases(preserve) {
        this.INSTANCES.forEach((storage) => {
            if (preserve && preserve === storage) {
                return;
            }
            storage.closeDatabase();
        });
    }
    /**
     * ! WARNING ! function requires at least one opened connection
     */
    /* public static clearObjectStores() {
      const storage = this.STORAGES[0];
      this.closeDatabases(storage);
  
      const names = Array.from(storage.db.objectStoreNames);
      const promises = names.map((name) => storage.clear(name));
      return Promise.all(promises);
    } */
    /* public static deleteDatabase() {
      this.closeDatabases();
  
      const storages = this.STORAGES;
      const dbNames = Array.from(new Set(storages.map((storage) => storage.name)));
      const promises = dbNames.map((dbName) => {
        this.deleteDatabaseByName(dbName);
      });
  
      return Promise.all(promises);
    } */
    /**
     * Promise will be resolved only when all connections are closed \
     * You can skip waiting since it'll be deleted after all connections are closed
     */
    static deleteDatabaseByName(dbName) {
        return new Promise((resolve, reject) => {
            this.INSTANCES.forEach((storage) => {
                if (storage.name === dbName) {
                    return storage.closeDatabase();
                }
            });
            const request = indexedDB.deleteDatabase(dbName);
            request.onerror = () => reject();
            request.onsuccess = () => resolve();
        });
    }
}
IDB.INSTANCES = [];
class IDBStorage {
    constructor(db, storeName) {
        this.storeName = storeName;
        this.log = logger(['IDB', db.name, storeName].join('-'));
        this.idb = IDB.create(db);
    }
    close() {
        return this.idb.closeDatabase();
    }
    delete(entryName, storeName) {
        // return Promise.resolve();
        const isArray = Array.isArray(entryName);
        if (!isArray) {
            entryName = [].concat(entryName);
        }
        return this.getObjectStore('readwrite', (objectStore) => {
            const promises = entryName.map((entryName) => objectStore.delete(entryName));
            return isArray ? promises : promises[0];
        }, DEBUG ? 'delete: ' + entryName.join(', ') : '', storeName);
    }
    clear(storeName) {
        return this.getObjectStore('readwrite', (objectStore) => objectStore.clear(), DEBUG ? 'clear' : '', storeName);
    }
    save(entryName, value, storeName) {
        // const handleError = (error: Error) => {
        //   this.log.error('save: transaction error:', entryName, value, db, error, error && error.name);
        //   if((!error || error.name === 'InvalidStateError')/*  && false */) {
        //     setTimeout(() => {
        //       this.save(entryName, value);
        //     }, 2e3);
        //   } else {
        //     //console.error('IndexedDB saveFile transaction error:', error, error && error.name);
        //   }
        // };
        const isArray = Array.isArray(entryName);
        if (!isArray) {
            entryName = [entryName];
            value = [value];
        }
        return this.getObjectStore('readwrite', (objectStore) => {
            const promises = entryName.map((entryName, idx) => objectStore.put(value[idx], entryName));
            return isArray ? promises : promises[0];
        }, DEBUG ? 'save: ' + entryName.join(', ') : '', storeName);
    }
    get(entryName, storeName) {
        // return Promise.reject();
        const isArray = Array.isArray(entryName);
        if (!isArray) {
            if (!entryName) {
                return undefined;
            }
            entryName = [].concat(entryName);
        }
        else if (!entryName.length) {
            return Promise.resolve([]);
        }
        return this.getObjectStore('readonly', (objectStore) => {
            const promises = entryName.map((entryName) => objectStore.get(entryName));
            return isArray ? promises : promises[0];
        }, DEBUG ? 'get: ' + entryName.join(', ') : '', storeName);
    }
    getObjectStore(mode_1, callback_1, log_1) {
        return __awaiter(this, arguments, void 0, function* (mode, callback, log, storeName = this.storeName) {
            let perf;
            if (log) {
                perf = performance.now();
                this.log(log + ': start');
            }
            const timeout = setTimeout(() => {
                this.log.error('transaction not finished', transaction, log);
            }, 10000);
            const _db = this.idb.openDatabase();
            const db = _db instanceof Promise ? yield _db : _db;
            let resolve, reject;
            const promise = new Promise((a, b) => [resolve, reject] = [a, b]);
            // * https://developer.chrome.com/blog/indexeddb-durability-mode-now-defaults-to-relaxed
            const transaction = db.transaction([storeName], mode, { durability: 'relaxed' });
            const onError = () => {
                clearTimeout(timeout);
                reject(transaction.error);
            };
            const onComplete = ( /* what: string */) => {
                clearTimeout(timeout);
                if (log) {
                    this.log(log + ': end', performance.now() - perf /* , what */);
                }
                const results = requests.map((r) => r.result);
                resolve(isArray ? results : results[0]);
                if (log) {
                    this.log(log + ': resolved', isArray ? results : results[0]);
                }
            };
            transaction.onerror = onError;
            // * have to wait while clearing or setting something
            const waitForTransactionComplete = mode === 'readwrite';
            if (waitForTransactionComplete) {
                transaction.oncomplete = () => onComplete( /* 'transaction' */);
            }
            const callbackResult = callback(transaction.objectStore(storeName), onComplete, onError);
            const isArray = Array.isArray(callbackResult);
            const requests = isArray ? callbackResult : [].concat(callbackResult);
            if (waitForTransactionComplete) {
                return promise;
            }
            const length = requests.length;
            let left = length;
            const onRequestFinished = () => {
                if (transaction.error) {
                    return;
                }
                if (!--left) {
                    onComplete( /* 'requests' */);
                }
            };
            for (let i = 0; i < length; ++i) {
                const request = requests[i];
                request.onerror = onError;
                request.onsuccess = onRequestFinished;
            }
            return promise;
        });
    }
    getAll(storeName) {
        return this.getObjectStore('readonly', (objectStore) => objectStore.getAll(), DEBUG ? 'getAll' : '', storeName);
    }
    getAllKeys(storeName) {
        return this.getObjectStore('readonly', (objectStore) => objectStore.getAllKeys(), DEBUG ? 'getAll' : '', storeName);
    }
    getAllEntries(storeName) {
        const entries = [];
        return new Promise((resolve, reject) => {
            this.getObjectStore('readonly', (objectStore, onComplete, onError) => {
                const request = objectStore.openCursor();
                request.onsuccess = (event) => {
                    const cursor = event.target.result;
                    if (cursor) {
                        entries.push([cursor.key, cursor.value]);
                        cursor.continue();
                    }
                    else {
                        onComplete();
                        resolve(entries);
                    }
                };
                request.onerror = onError;
                return [];
            }, DEBUG ? 'getAllEntries' : '', storeName).catch(reject);
        });
    }
}
export default IDBStorage;
