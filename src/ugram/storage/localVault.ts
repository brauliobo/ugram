import {AccountDatabase, getDatabaseState} from '@config/databases/state';
import {ActiveAccountNumber} from '@lib/accounts/types';
import AppStorage from '@lib/storage';

type LocalVaultStorage = Record<string, unknown>;

export default class LocalVault<Schema extends Record<string, unknown> = Record<string, unknown>> {
  private storage: AppStorage<LocalVaultStorage, AccountDatabase>;

  constructor(accountNumber: ActiveAccountNumber, private scope: string) {
    this.storage = new AppStorage(getDatabaseState(accountNumber), 'ugramVault');
  }

  private getKey(key: string) {
    return `${this.scope}:${key}`;
  }

  public get<Key extends Extract<keyof Schema, string>>(key: Key) {
    return this.storage.get(this.getKey(key)) as Promise<Schema[Key] | undefined>;
  }

  public set<Key extends Extract<keyof Schema, string>>(key: Key, value: Schema[Key]) {
    return this.storage.set({[this.getKey(key)]: value});
  }

  public delete<Key extends Extract<keyof Schema, string>>(key: Key) {
    return this.storage.delete(this.getKey(key));
  }

  public async getAll(): Promise<Partial<Schema>> {
    const prefix = `${this.scope}:`;
    const result: Record<string, unknown> = {};

    for(const [key, value] of await this.storage.getAllEntries()) {
      if(typeof key === 'string' && key.startsWith(prefix)) {
        result[key.slice(prefix.length)] = value;
      }
    }

    return result as Partial<Schema>;
  }

  public async clear() {
    const prefix = `${this.scope}:`;
    const keys = await this.storage.getAllKeys();

    await Promise.all(keys.map((key) => {
      return typeof key === 'string' && key.startsWith(prefix) ?
        this.storage.delete(key) :
        undefined;
    }));
  }
}
