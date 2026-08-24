import AppStorage from '@lib/storage';
import { getDatabaseState, getOldDatabaseState } from '@config/databases/state';
export default class StateStorage extends AppStorage {
    constructor(accountNumber) {
        const db = accountNumber === 'old' ?
            getOldDatabaseState() :
            getDatabaseState(accountNumber);
        super(db, 'session');
    }
}
