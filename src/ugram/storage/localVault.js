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
        return this.storage.set({ [this.getKey(key)]: value });
    }
    delete(key) {
        return this.storage.delete(this.getKey(key));
    }
    getAll() {
        return __awaiter(this, void 0, void 0, function* () {
            const prefix = `${this.scope}:`;
            const result = {};
            for (const [key, value] of yield this.storage.getAllEntries()) {
                if (typeof key === 'string' && key.startsWith(prefix)) {
                    result[key.slice(prefix.length)] = value;
                }
            }
            return result;
        });
    }
    clear() {
        return __awaiter(this, void 0, void 0, function* () {
            const prefix = `${this.scope}:`;
            const keys = yield this.storage.getAllKeys();
            yield Promise.all(keys.map((key) => {
                return typeof key === 'string' && key.startsWith(prefix) ?
                    this.storage.delete(key) :
                    undefined;
            }));
        });
    }
}
