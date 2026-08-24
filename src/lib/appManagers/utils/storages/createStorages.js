import { getDatabaseState, getOldDatabaseState } from '@config/databases/state';
import AppStorage from '@lib/storage';
export default function createStorages(accountNumber) {
    const names = ['users', 'chats', 'dialogs'];
    const storages = {};
    for (const name of names) {
        // @ts-ignore
        storages[name] = new AppStorage(accountNumber === undefined ? getOldDatabaseState() : getDatabaseState(accountNumber), name);
    }
    return storages;
}
