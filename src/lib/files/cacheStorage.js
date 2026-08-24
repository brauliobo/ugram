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
import blobConstruct from '@helpers/blob/blobConstruct';
import deferredPromise from '@helpers/cancellablePromise';
import makeError from '@helpers/makeError';
import readBlobAsUint8Array from '@helpers/blob/readBlobAsUint8Array';
import EncryptionKeyStore from '@lib/passcode/keyStore';
import cryptoMessagePort from '@lib/crypto/cryptoMessagePort';
import DeferredIsUsingPasscode from '@lib/passcode/deferredIsUsingPasscode';
import MemoryWriter from '@lib/files/memoryWriter';
import pause from '@helpers/schedulers/pause';
import { HTTPHeaderNames } from '@lib/constants';
const cacheStorageDbConfig = {
    cachedAssets: {
        encryptable: false
    },
    cachedBackgrounds: {
        encryptable: false
    },
    cachedFiles: {
        encryptable: true
    },
    cachedStreamChunks: {
        encryptable: true
    },
    cachedHlsQualityFiles: {
        encryptable: true
    },
    cachedHlsStreamChunks: {
        encryptable: true
    }
};
const defaultOperationTimeout = 15e3;
const minimalBlockingIterationTotalTimeout = defaultOperationTimeout; // make sure this is at least a few seconds if the default one gets modified
const minimalBlockingAllowedTimePerBulk = 4;
class CacheStorageController {
    static canUseCacheStorage() {
        return typeof caches !== 'undefined' && typeof caches.open === 'function';
    }
    // private log: ReturnType<typeof logger> = logger('CS');
    constructor(dbName) {
        var _a;
        this.dbName = dbName;
        this.useStorage = true;
        if (Modes.test) {
            this.dbName += '_test';
        }
        if (CacheStorageController.STORAGES.length) {
            this.useStorage = CacheStorageController.STORAGES[0].useStorage;
        }
        this.config = (_a = Object.entries(cacheStorageDbConfig).find(([name]) => name === dbName)) === null || _a === void 0 ? void 0 : _a[1];
        this.openDatabase();
        CacheStorageController.STORAGES.push(this);
    }
    forget() {
        CacheStorageController.STORAGES = CacheStorageController.STORAGES.filter(storage => storage !== this);
    }
    get isEncryptable() {
        var _a;
        return (_a = this.config) === null || _a === void 0 ? void 0 : _a.encryptable;
    }
    static encrypt(blob) {
        return __awaiter(this, void 0, void 0, function* () {
            const key = yield EncryptionKeyStore.get();
            const dataAsBuffer = yield readBlobAsUint8Array(blob);
            const type = blob.type;
            const result = yield cryptoMessagePort.invokeCryptoNew({
                method: 'aes-local-encrypt',
                args: [{
                        key,
                        data: dataAsBuffer
                    }],
                transfer: [dataAsBuffer.buffer]
            });
            return new Blob([result], { type });
        });
    }
    static decrypt(blob) {
        return __awaiter(this, void 0, void 0, function* () {
            const key = yield EncryptionKeyStore.get();
            const dataAsBuffer = yield readBlobAsUint8Array(blob);
            const type = blob.type;
            const result = yield cryptoMessagePort.invokeCryptoNew({
                method: 'aes-local-decrypt',
                args: [{
                        key,
                        encryptedData: dataAsBuffer
                    }],
                transfer: [dataAsBuffer.buffer]
            });
            return new Blob([result], { type });
        });
    }
    getDisabledPromises() {
        return [CacheStorageController.disabledPromise, CacheStorageController.disabledPromisesByKey.get(this.dbName)].filter(Boolean);
    }
    waitToEnable() {
        return __awaiter(this, void 0, void 0, function* () {
            // Note: even if initially there was one disabled promise, another one could be added while we are waiting
            let disabledPromises;
            while ((disabledPromises = this.getDisabledPromises()).length) {
                yield Promise.all(disabledPromises);
            }
        });
    }
    openDatabase() {
        var _a;
        if (!CacheStorageController.canUseCacheStorage()) {
            this.useStorage = false;
            return Promise.resolve(undefined);
        }
        return (_a = this.openDbPromise) !== null && _a !== void 0 ? _a : (this.openDbPromise = caches.open(this.dbName));
    }
    delete(entryName) {
        return this.timeoutOperation((cache) => cache.delete('/' + entryName));
    }
    /**
     * Requires reconnection in order to save to disc again
     */
    deleteAll() {
        this.openDbPromise = undefined;
        if (!CacheStorageController.canUseCacheStorage()) {
            this.useStorage = false;
            return Promise.resolve(false);
        }
        return caches.delete(this.dbName);
    }
    reset() {
        this.openDbPromise = undefined;
    }
    minimalBlockingIterateResponses(callback) {
        return __awaiter(this, void 0, void 0, function* () {
            yield this.waitToEnable();
            const batchSize = 10;
            yield this.timeoutOperation((cache) => __awaiter(this, void 0, void 0, function* () {
                const allKeys = yield cache.keys();
                let prevTime = performance.now();
                for (let i = 0; i < allKeys.length; i += batchSize) {
                    const slice = allKeys.slice(i, i + batchSize);
                    yield Promise.all(slice.map((key) => __awaiter(this, void 0, void 0, function* () {
                        const response = yield cache.match(key);
                        const callbackResult = callback({ request: key, response, cache });
                        if (callbackResult instanceof Promise)
                            yield callbackResult;
                    })));
                    const now = performance.now();
                    if (now - prevTime > minimalBlockingAllowedTimePerBulk) {
                        yield pause(0); // give back control to the event loop
                        prevTime = now;
                    }
                }
            }), minimalBlockingIterationTotalTimeout);
        });
    }
    has(entryName) {
        return __awaiter(this, void 0, void 0, function* () {
            const response = yield this.timeoutOperation((cache) => cache.match('/' + entryName));
            return !!response;
        });
    }
    get(entryName) {
        return __awaiter(this, void 0, void 0, function* () {
            var _a;
            yield this.waitToEnable();
            const response = yield this.timeoutOperation((cache) => cache.match('/' + entryName));
            if (!response)
                return undefined;
            if (((_a = this.config) === null || _a === void 0 ? void 0 : _a.encryptable) && (yield DeferredIsUsingPasscode.isUsingPasscode())) {
                return new Response(yield CacheStorageController.decrypt(yield response.blob()), {
                    headers: response.headers,
                    status: response.status,
                    statusText: response.statusText
                });
            }
            return response;
        });
    }
    save(_a) {
        return __awaiter(this, arguments, void 0, function* ({ entryName, response, size, contentType }) {
            var _b;
            yield this.waitToEnable();
            // Avoids modifying read-only headers (e.g. the response returned from `fetch`)
            let result = new Response(response.body, {
                headers: Object.assign(Object.assign(Object.assign({}, Object.fromEntries(response.headers)), { [HTTPHeaderNames.cachedTime]: Math.floor(Date.now() / 1000 | 0).toString(), [HTTPHeaderNames.contentLength]: size.toString() }), (contentType ? { [HTTPHeaderNames.contentType]: contentType } : {})),
                status: response.status,
                statusText: response.statusText
            });
            if (((_b = this.config) === null || _b === void 0 ? void 0 : _b.encryptable) && (yield DeferredIsUsingPasscode.isUsingPasscode())) {
                result = new Response(yield CacheStorageController.encrypt(yield response.blob()), {
                    headers: result.headers,
                    status: result.status,
                    statusText: result.statusText
                });
            }
            return this.timeoutOperation((cache) => cache.put('/' + entryName, result));
        });
    }
    getFile(fileName, method = 'blob') {
        // if(method === 'blob') {
        //   return Promise.reject(makeError('NO_ENTRY_FOUND'));
        // }
        // const str = `get fileName: ${fileName}`;
        // console.time(str);
        return this.get(fileName).then((response) => {
            if (!response) {
                // console.warn('getFile:', response, fileName);
                throw makeError('NO_ENTRY_FOUND');
            }
            const promise = response[method]();
            // promise.then(() => {
            //   console.timeEnd(str);
            // });
            return promise;
        });
    }
    saveFile(fileName, blob) {
        // return Promise.resolve(blobConstruct([blob]));
        if (!(blob instanceof Blob)) {
            blob = blobConstruct(blob);
        }
        const response = new Response(blob);
        return this.save({ entryName: fileName, response, size: blob.size }).then(() => blob);
    }
    timeoutOperation(callback, operationTimeout = defaultOperationTimeout) {
        if (!this.useStorage) {
            return Promise.reject(makeError('STORAGE_OFFLINE'));
        }
        return new Promise((resolve, reject) => __awaiter(this, void 0, void 0, function* () {
            let rejected = false;
            const timeout = setTimeout(() => {
                reject();
                // console.warn('CACHESTORAGE TIMEOUT');
                rejected = true;
            }, operationTimeout);
            try {
                const cache = yield this.openDatabase();
                if (!cache) {
                    this.useStorage = false;
                    this.openDbPromise = undefined;
                    throw 'no cache?';
                }
                const res = yield callback(cache);
                if (rejected)
                    return;
                resolve(res);
            }
            catch (err) {
                reject(err);
            }
            clearTimeout(timeout);
        }));
    }
    prepareWriting(fileName, fileSize, mimeType) {
        return {
            deferred: deferredPromise(),
            getWriter: () => {
                const writer = new MemoryWriter(mimeType, fileSize, (blob) => {
                    return this.saveFile(fileName, blob).catch(() => blob);
                });
                return writer;
            }
        };
    }
    static toggleStorage(enabled, _clearWrite) {
        this.STORAGES.forEach((storage) => {
            storage.useStorage = enabled;
        });
        return Promise.resolve();
    }
    static deleteAllStorages() {
        return __awaiter(this, void 0, void 0, function* () {
            const storageNames = Object.keys(cacheStorageDbConfig);
            yield Promise.all(storageNames.map((storageName) => __awaiter(this, void 0, void 0, function* () {
                const storage = new CacheStorageController(storageName);
                yield storage.deleteAll();
            })));
        });
    }
    static temporarilyToggle(enabled) {
        var _a;
        if (enabled) {
            (_a = this.disabledPromise) === null || _a === void 0 ? void 0 : _a.resolve();
            this.disabledPromise = undefined;
        }
        else if (!this.disabledPromise) {
            this.disabledPromise = deferredPromise();
        }
    }
    static temporarilyToggleByName(name, enabled) {
        var _a;
        const hadPromise = this.disabledPromisesByKey.has(name);
        if (enabled) {
            (_a = this.disabledPromisesByKey.get(name)) === null || _a === void 0 ? void 0 : _a.resolve();
            this.disabledPromisesByKey.delete(name);
        }
        else if (!hadPromise) {
            this.disabledPromisesByKey.set(name, deferredPromise());
        }
    }
    static temporarilyToggleByNames(names, enabled) {
        names.forEach(name => this.temporarilyToggleByName(name, enabled));
    }
    static clearEncryptableStorages() {
        return __awaiter(this, void 0, void 0, function* () {
            const encryptableStorageNames = Object.entries(cacheStorageDbConfig)
                .filter(([, { encryptable }]) => encryptable)
                .map(([name]) => name);
            yield this.clearStoragesByNames(encryptableStorageNames);
        });
    }
    static clearStoragesByNames(names) {
        return __awaiter(this, void 0, void 0, function* () {
            yield Promise.all(names.map((storageName) => __awaiter(this, void 0, void 0, function* () {
                // Make sure we have all storages in current thread, can't get from .STORAGES
                const storage = new CacheStorageController(storageName);
                try {
                    yield storage.deleteAll();
                }
                catch (e) {
                    console.error(e);
                }
                finally {
                    storage.forget();
                }
                // Don't redo to this, as if the cache is too large, it will throw on `cache.keys()`
                // await storage.timeoutOperation(async(cache) => {
                //   const keys = await cache.keys();
                //   await Promise.all(keys.map(request => cache.delete(request)));
                // });
            })));
        });
    }
    static getOpenEncryptableStorages() {
        return this.STORAGES.filter(storage => storage.isEncryptable);
    }
    static resetOpenEncryptableCacheStorages() {
        const storages = this.getOpenEncryptableStorages();
        storages.forEach(storage => storage.reset());
    }
    static getOpenStoragesByNames(names) {
        return this.STORAGES.filter(storage => names.includes(storage.dbName));
    }
    static resetOpenStoragesByNames(names) {
        return __awaiter(this, void 0, void 0, function* () {
            const storages = this.getOpenStoragesByNames(names);
            storages.forEach(storage => storage.reset());
        });
    }
}
CacheStorageController.STORAGES = [];
CacheStorageController.disabledPromisesByKey = new Map();
export default CacheStorageController;
