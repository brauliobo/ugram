import { MOUNT_CLASS_TO } from '@config/debug';
import LocalStorageController from '@lib/localStorage';
const sessionStorage = new LocalStorageController([
    'account1',
    'account2',
    'account3',
    'account4',
    'auth_key_fingerprint',
    'user_auth',
    'dc'
]);
MOUNT_CLASS_TO.appStorage = sessionStorage;
export default sessionStorage;
