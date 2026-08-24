var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import DEBUG from '@config/debug';
import toArray from '@helpers/array/toArray';
import convertToUint8Array from '@helpers/bytes/convertToUint8Array';
import { IS_WORKER } from '@helpers/context';
import formatBytesPure from '@helpers/formatBytesPure';
import asyncThrottle from '@helpers/schedulers/asyncThrottle';
import cryptoMessagePort from '@lib/crypto/cryptoMessagePort';
import IDBStorage from '@lib/files/idb';
import { logger } from '@lib/logger';
import MTProtoMessagePort from '@lib/mainWorker/mainMessagePort';
import EncryptionKeyStore from '@lib/passcode/keyStore';
;
class EncryptedStorageLayer {
    constructor(db, encryptedStoreName) {
        this.db = db;
        this.encryptedStoreName = encryptedStoreName;
        this.saveToIDB = () => __awaiter(this, void 0, void 0, function* () {
            yield this.waitToLoad();
            const startTime = performance.now();
            const encryptedData = yield EncryptedStorageLayer.encrypt(this.data);
            const encryptedDataSize = encryptedData.length;
            const encryptionTime = performance.now();
            yield this.storage.save(EncryptedStorageLayer.STORAGE_KEY, encryptedData);
            const endTime = performance.now();
            if (DEBUG && IS_WORKER) {
                /**
                 * The time it takes is very random, it might be because of the busy-ness of the crypto worker and the indexed DB
                 *
                 * Can be a log for 5.5 KB in 8ms, and then another for 40 KB in just 3ms
                 * Or a whole MegaByte in just 20ms which is not proportional at all
                 */
                const f = (n) => n.toFixed(2);
                const port = MTProtoMessagePort.getInstance();
                port.invokeVoid('log', `[${this.db.name}-${this.encryptedStoreName}] Encrypted and saved ` +
                    `${encryptedDataSize} bytes (${formatBytesPure(encryptedDataSize, 2)}) of data in ${f(endTime - startTime)}ms ` +
                    `-- (encrypted in ${f(encryptionTime - startTime)}ms, saved in ${f(endTime - encryptionTime)}ms)`);
            }
        });
        this.saveToIDBThrottled = asyncThrottle(() => this.saveToIDB(), EncryptedStorageLayer.STORAGE_THROTTLE_TIME_MS);
        this.storage = new IDBStorage(db, encryptedStoreName);
        this.log = logger(`encrypted-storage-${encryptedStoreName}`);
    }
    static getInstance(db, encryptedStoreName) {
        const key = this.getStorageKey(db.name, encryptedStoreName);
        if (this.instances.has(key))
            return this.instances.get(key);
        const instance = new EncryptedStorageLayer(db, encryptedStoreName);
        this.instances.set(key, instance);
        return instance;
    }
    static getStorageKey(dbName, storeName) {
        return `${dbName}**${storeName}`;
    }
    static encrypt(data) {
        return __awaiter(this, void 0, void 0, function* () {
            if (!Object.keys(data).length)
                return null;
            const key = yield EncryptionKeyStore.get();
            const dataAsBuffer = convertToUint8Array(JSON.stringify(data));
            const result = yield cryptoMessagePort.invokeCryptoNew({
                method: 'aes-local-encrypt',
                args: [{
                        key,
                        data: dataAsBuffer
                    }],
                transfer: [dataAsBuffer.buffer]
            });
            return result;
        });
    }
    static decrypt(data) {
        return __awaiter(this, void 0, void 0, function* () {
            const key = yield EncryptionKeyStore.get();
            const result = yield cryptoMessagePort.invokeCryptoNew({
                method: 'aes-local-decrypt',
                args: [{
                        key,
                        encryptedData: data
                    }],
                transfer: [data.buffer]
            });
            const decoded = new TextDecoder().decode(result);
            return JSON.parse(decoded);
        });
    }
    loadEncrypted() {
        (() => __awaiter(this, void 0, void 0, function* () {
            this.loadingDataPromise = this.loadFromIDB();
            yield this.loadingDataPromise;
            this.loadingDataPromise = undefined;
        }))();
    }
    loadDecrypted(data) {
        return __awaiter(this, void 0, void 0, function* () {
            this.log('loading decrypted', data);
            this.data = data;
            yield this.saveToIDB();
        });
    }
    waitToLoad() {
        if (this.loadingDataPromise)
            return this.loadingDataPromise;
    }
    loadFromIDB() {
        return __awaiter(this, void 0, void 0, function* () {
            try {
                const storageData = yield this.storage.get(EncryptedStorageLayer.STORAGE_KEY);
                if (storageData === null || storageData === undefined)
                    throw null;
                if (!(storageData instanceof Uint8Array))
                    throw new Error('Stored data in encrypted store is not a Uint8Array'); // Should not happen but anyway))
                const decrypted = yield EncryptedStorageLayer.decrypt(storageData);
                this.data = decrypted;
            }
            catch (error) {
                if (error)
                    this.log(error);
                this.data = {};
            }
            return this.data;
        });
    }
    reEncrypt() {
        return __awaiter(this, void 0, void 0, function* () {
            yield this.saveToIDB();
        });
    }
    save(entryName, value) {
        return __awaiter(this, void 0, void 0, function* () {
            yield this.waitToLoad();
            const names = toArray(entryName);
            const values = toArray(value);
            names.forEach((name, idx) => {
                this.data[name] = values[idx];
            });
            this.saveToIDBThrottled();
        });
    }
    get(entryNames) {
        return __awaiter(this, void 0, void 0, function* () {
            yield this.waitToLoad();
            return entryNames.map((entryName) => this.data[entryName]);
        });
    }
    getAllEntries() {
        return __awaiter(this, void 0, void 0, function* () {
            yield this.waitToLoad();
            return Object.entries(this.data);
        });
    }
    getAll() {
        return __awaiter(this, void 0, void 0, function* () {
            yield this.waitToLoad();
            return Object.values(this.data);
        });
    }
    getAllKeys() {
        return __awaiter(this, void 0, void 0, function* () {
            yield this.waitToLoad();
            return Object.keys(this.data);
        });
    }
    delete(entryName) {
        return __awaiter(this, void 0, void 0, function* () {
            yield this.waitToLoad();
            const names = toArray(entryName);
            names.forEach(name => {
                delete this.data[name];
            });
            this.saveToIDBThrottled();
        });
    }
    clear() {
        return __awaiter(this, void 0, void 0, function* () {
            // await this.waitToLoad();
            this.data = {};
            yield this.storage.clear();
        });
    }
}
EncryptedStorageLayer.STORAGE_KEY = 'data';
// private static STORAGE_THROTTLE_TIME_MS = 250;
/**
 * Having a delay here can break the app after logout, due to the fact that some updates might be queued in here before the
 * storages were disabled, and after the timeout it will save the data anyway (that might have been cleared for logout)
 */
EncryptedStorageLayer.STORAGE_THROTTLE_TIME_MS = 0;
EncryptedStorageLayer.instances = new Map();
export default EncryptedStorageLayer;
