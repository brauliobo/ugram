import {getDatabaseState} from '@config/databases/state';
import AppStorage from '@lib/storage';
export default class LocalVault {
    constructor(accountNumber, scope) {
        this.scope = scope;
        this.storage = new AppStorage(getDatabaseState(accountNumber), 'ugramVault');
    }
    getKey(key) {
        return `${this.scope}:${key}`;
    }
    get(key) {
        return this.storage.get(this.getKey(key));
    }
    set(key, value) {
        return this.storage.set({[this.getKey(key)]: value});
    }
    delete(key) {
        return this.storage.delete(this.getKey(key));
    }
    async getAll() {
        const prefix = `${this.scope}:`;
        const result = {};
        for(const [key, value] of await this.storage.getAllEntries()) {
            if(typeof key === 'string' && key.startsWith(prefix)) {
                result[key.slice(prefix.length)] = value;
            }
        }
        return result;
    }
    async clear() {
        const prefix = `${this.scope}:`;
        const keys = await this.storage.getAllKeys();
        await Promise.all(keys.map((key) => {
            return typeof key === 'string' && key.startsWith(prefix) ?
                this.storage.delete(key) :
                undefined;
        }));
    }
}
