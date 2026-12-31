import IDBStorage from '@lib/files/idb';
import {getDatabaseState} from '@config/databases/state';

/**
 * Runs in the app's page before the app: stores what an account that logged in earlier left
 * behind, its key and its own user. `AppStorage` waits for the app's passcode check, so
 * the user is written to the database beneath it.
 */
export async function seedAccount({number, user, authKey, serverSalt, date}) {
  localStorage.setItem(`account${number}`, JSON.stringify({
    userId: user.id,
    dcId: 2,
    date,
    dc2_auth_key: authKey,
    dc2_server_salt: serverSalt
  }));
  await new IDBStorage(getDatabaseState(number), 'users').save(user.id, user);
}
