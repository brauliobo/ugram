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
export const CACHE_MISS = 'NO_ENTRY_FOUND';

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
    static async encrypt(blob) {
        const key = await EncryptionKeyStore.get();
        const dataAsBuffer = await readBlobAsUint8Array(blob);
        const type = blob.type;
        const result = await cryptoMessagePort.invokeCryptoNew({
            method: 'aes-local-encrypt',
            args: [{
                    key,
                    data: dataAsBuffer
                }],
            transfer: [dataAsBuffer.buffer]
        });
        return new Blob([result], { type });

    }
    static async decrypt(blob) {
        const key = await EncryptionKeyStore.get();
        const dataAsBuffer = await readBlobAsUint8Array(blob);
        const type = blob.type;
        const result = await cryptoMessagePort.invokeCryptoNew({
            method: 'aes-local-decrypt',
            args: [{
                    key,
                    encryptedData: dataAsBuffer
                }],
            transfer: [dataAsBuffer.buffer]
        });
        return new Blob([result], { type });

    }
    getDisabledPromises() {
        return [CacheStorageController.disabledPromise, CacheStorageController.disabledPromisesByKey.get(this.dbName)].filter(Boolean);
    }
    async waitToEnable() {
        // Note: even if initially there was one disabled promise, another one could be added while we are waiting
        let disabledPromises;
        while ((disabledPromises = this.getDisabledPromises()).length) {
            await Promise.all(disabledPromises);
        }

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
    async minimalBlockingIterateResponses(callback) {
        await this.waitToEnable();
        const batchSize = 10;
        await this.timeoutOperation(async(cache) => {
            const allKeys = await cache.keys();
            let prevTime = performance.now();
            for (let i = 0; i < allKeys.length; i += batchSize) {
                const slice = allKeys.slice(i, i + batchSize);
                await Promise.all(slice.map(async(key) => {
                    const response = await cache.match(key);
                    const callbackResult = callback({request: key, response, cache});
                    if (callbackResult instanceof Promise)
                        await callbackResult;
                }));
                const now = performance.now();
                if (now - prevTime > minimalBlockingAllowedTimePerBulk) {
                    await pause(0); // give back control to the event loop
                    prevTime = now;
                }
            }
        }, minimalBlockingIterationTotalTimeout);

    }
    async has(entryName) {
        const response = await this.timeoutOperation((cache) => cache.match('/' + entryName));
        return !!response;

    }
    async get(entryName) {
        var _a;
        await this.waitToEnable();
        const response = await this.timeoutOperation((cache) => cache.match('/' + entryName));
        if (!response)
            return undefined;
        if (((_a = this.config) === null || _a === void 0 ? void 0 : _a.encryptable) && (await DeferredIsUsingPasscode.isUsingPasscode())) {
            return new Response(await CacheStorageController.decrypt(await response.blob()), {
                headers: response.headers,
                status: response.status,
                statusText: response.statusText
            });
        }
        return response;

    }
    async save({entryName, response, size, contentType}) {
        var _b;
        await this.waitToEnable();
        const shouldEncrypt = ((_b = this.config) === null || _b === void 0 ? void 0 : _b.encryptable) && (await DeferredIsUsingPasscode.isUsingPasscode());
        const headers = Object.assign(
            Object.assign(
                Object.assign({}, Object.fromEntries(response.headers)),
                {
                    [HTTPHeaderNames.cachedTime]: Math.floor(Date.now() / 1000 | 0).toString(),
                    [HTTPHeaderNames.contentLength]: (size ?? 0).toString()
                }
            ),
            contentType ? {[HTTPHeaderNames.contentType]: contentType} : {}
        );
        const body = shouldEncrypt ?
            await CacheStorageController.encrypt(await response.blob()) :
            response.body;
        // Avoids modifying read-only headers (e.g. the response returned from `fetch`)
        const result = new Response(body, {
            headers,
            status: response.status,
            statusText: response.statusText
        });
        return this.timeoutOperation((cache) => cache.put('/' + entryName, result));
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
                throw makeError(CACHE_MISS);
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
        return new Promise(async(resolve, reject) => {
            let rejected = false;
            const timeout = setTimeout(() => {
                reject();
                // console.warn('CACHESTORAGE TIMEOUT');
                rejected = true;
            }, operationTimeout);
            try {
                const cache = await this.openDatabase();
                if (!cache) {
                    this.useStorage = false;
                    this.openDbPromise = undefined;
                    throw 'no cache?';
                }
                const res = await callback(cache);
                if (rejected)
                    return;
                resolve(res);
            }
            catch (err) {
                reject(err);
            }
            clearTimeout(timeout);
        });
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
    static async deleteAllStorages() {
        const storageNames = Object.keys(cacheStorageDbConfig);
        await Promise.all(storageNames.map(async(storageName) => {
            const storage = new CacheStorageController(storageName);
            await storage.deleteAll();
        }));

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
    static async clearEncryptableStorages() {
        const encryptableStorageNames = Object.entries(cacheStorageDbConfig)
            .filter(([, { encryptable }]) => encryptable)
            .map(([name]) => name);
        await this.clearStoragesByNames(encryptableStorageNames);

    }
    static async clearStoragesByNames(names) {
        await Promise.all(names.map(async(storageName) => {
            // Make sure we have all storages in current thread, can't get from .STORAGES
            const storage = new CacheStorageController(storageName);
            try {
                await storage.deleteAll();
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
        }));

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
    static async resetOpenStoragesByNames(names) {
        const storages = this.getOpenStoragesByNames(names);
        storages.forEach(storage => storage.reset());

    }
}
CacheStorageController.STORAGES = [];
CacheStorageController.disabledPromisesByKey = new Map();
export default CacheStorageController;
