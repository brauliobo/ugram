import {getDatabaseState} from '@config/databases/state';
import AppStorage from '@lib/storage';
export default class LocalVault {
  constructor(accountNumber, scope, storage) {
    this.scope = scope;
    this.storage = storage || new AppStorage(getDatabaseState(accountNumber), 'ugramVault');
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
      if(typeof key === 'string' && key.startsWith(prefix) && value !== undefined) {
        result[key.slice(prefix.length)] = value;
      }
    }
    const cache = typeof this.storage.getCache === 'function' ? this.storage.getCache() : undefined;
    if(cache) {
      for(const key in cache) {
        if(!key.startsWith(prefix)) {
          continue;
        }
        const shortKey = key.slice(prefix.length);
        if(cache[key] === undefined) {
          delete result[shortKey];
        } else {
          result[shortKey] = cache[key];
        }
      }
    }
    return result;
  }
  async clear() {
    const prefix = `${this.scope}:`;
    const keys = new Set(await this.storage.getAllKeys());
    const cache = typeof this.storage.getCache === 'function' ? this.storage.getCache() : undefined;
    if(cache) {
      for(const key in cache) {
        if(key.startsWith(prefix)) {
          keys.add(key);
        }
      }
    }
    await Promise.all([...keys].map((key) => {
      return typeof key === 'string' && key.startsWith(prefix) ?
        this.storage.delete(key) :
        undefined;
    }));
  }
}
