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
    async waitForSaves() {
        const saved = await Promise.all(Object.values(this.storages).map((storage) => storage.waitForSaves()));
        return saved.every(Boolean);
    }
    async loadStorage(name) {
        return this.loadStorages().then((storagesResults) => {
            return {
                storage: this.storages[name],
                results: storagesResults[name]
            };
        });
    }
    static async moveAccountStorages(fromAccount, toAccount) {
        const promises = this.allStoreNames.map(async(storeName) => {
            const sourceStorage = new AppStorage(getDatabaseState(fromAccount), storeName);
            const targetStorage = new AppStorage(getDatabaseState(toAccount), storeName);
            const sourceEntries = await sourceStorage.getAllEntries();
            if (sourceEntries.length)
                await targetStorage.set(Object.fromEntries(sourceEntries));
        });
        await Promise.all(promises);
    }
    static async clearAllStoresForAccount(accountNumber) {
        const promises = this.allStoreNames.map((storeName) => {
            const storage = new AppStorage(getDatabaseState(accountNumber), storeName);
            return storage.clear();
        });
        await Promise.all(promises);
    }
    /**
     * The session storage is populated by default for all accounts even if there is no user logged for them
     *
     * It's more for the case when there was a passcode activated so we don't leave the encrypted data there
     */
    static async clearSessionStores() {
        const promises = [/* 1, */ 2, 3, 4].map(async(accountNumber) => {
            const storage = new AppStorage(getDatabaseState(accountNumber), 'session');
            await storage.clear();
        });
        await Promise.all(promises);
    }
    static async shiftStorages(upTo) {
        for (let i = upTo; i <= MAX_ACCOUNTS; i++) {
            await this.clearAllStoresForAccount(i);
            if (i < MAX_ACCOUNTS) {
                await this.moveAccountStorages((i + 1), i);
            }
        }
    }
}
AppStoragesManager.allStoreNames = getDatabaseState(1).stores.map((store) => store.name);
