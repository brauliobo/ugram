var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { getDatabaseState } from '@config/databases/state';
import { MAX_ACCOUNTS } from '@lib/accounts/constants';
import AppStorage from '@lib/storage';
import { AppManager } from '@appManagers/manager';
import createStorages from '@appManagers/utils/storages/createStorages';
import loadStorages from '@appManagers/utils/storages/loadStorages';
export class AppStoragesManager extends AppManager {
    constructor(accountNumber, resetStoragesPromise) {
        super();
        this.resetStoragesPromise = resetStoragesPromise;
        this.name = 'STORAGES';
        this.storages = createStorages(accountNumber);
        this._accountNumber = accountNumber;
        // this.loadPromise = deferredPromise();
    }
    loadStorages() {
        var _a;
        return ((_a = this.loadStoragesPromise) !== null && _a !== void 0 ? _a : (this.loadStoragesPromise = loadStorages(this._accountNumber, this.storages, this.resetStoragesPromise)));
        // loadStorages(this.storages).then((storagesResults) => {
        // this.loadPromise.resolve(storagesResults);
        // });
        // return this.loadPromise;
    }
    // public setStoragesResults(storagesResults: StoragesResults) {
    //   this.loadPromise.resolve(storagesResults);
    // }
    loadStorage(name) {
        return __awaiter(this, void 0, void 0, function* () {
            return this.loadStorages().then((storagesResults) => {
                return {
                    storage: this.storages[name],
                    results: storagesResults[name]
                };
            });
        });
    }
    static moveAccountStorages(fromAccount, toAccount) {
        return __awaiter(this, void 0, void 0, function* () {
            const promises = this.allStoreNames.map((storeName) => __awaiter(this, void 0, void 0, function* () {
                const sourceStorage = new AppStorage(getDatabaseState(fromAccount), storeName);
                const targetStorage = new AppStorage(getDatabaseState(toAccount), storeName);
                const sourceEntries = yield sourceStorage.getAllEntries();
                if (sourceEntries.length)
                    yield targetStorage.set(Object.fromEntries(sourceEntries));
            }));
            yield Promise.all(promises);
        });
    }
    static clearAllStoresForAccount(accountNumber) {
        return __awaiter(this, void 0, void 0, function* () {
            const promises = this.allStoreNames.map((storeName) => {
                const storage = new AppStorage(getDatabaseState(accountNumber), storeName);
                return storage.clear();
            });
            yield Promise.all(promises);
        });
    }
    /**
     * The session storage is populated by default for all accounts even if there is no user logged for them
     *
     * It's more for the case when there was a passcode activated so we don't leave the encrypted data there
     */
    static clearSessionStores() {
        return __awaiter(this, void 0, void 0, function* () {
            const promises = [/* 1, */ 2, 3, 4].map((accountNumber) => __awaiter(this, void 0, void 0, function* () {
                const storage = new AppStorage(getDatabaseState(accountNumber), 'session');
                yield storage.clear();
            }));
            yield Promise.all(promises);
        });
    }
    static shiftStorages(upTo) {
        return __awaiter(this, void 0, void 0, function* () {
            for (let i = upTo; i <= MAX_ACCOUNTS; i++) {
                yield this.clearAllStoresForAccount(i);
                if (i < MAX_ACCOUNTS) {
                    yield this.moveAccountStorages((i + 1), i);
                }
            }
        });
    }
}
AppStoragesManager.allStoreNames = getDatabaseState(1).stores.map((store) => store.name);
