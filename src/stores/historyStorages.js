import { createStore } from 'solid-js/store';
import createHistoryStorage from '@appManagers/utils/messages/createHistoryStorage';
import { MOUNT_CLASS_TO } from '@config/debug';
const cache = {};
export default function useHistoryStorage(key) {
    if (!key)
        return;
    return _useHistoryStorage(key)[0];
}
export function _useHistoryStorage(key) {
    var _a;
    return (_a = cache[key]) !== null && _a !== void 0 ? _a : (cache[key] = createStore(createHistoryStorage(key)));
}
export function _deleteHistoryStorage(key) {
    delete cache[key];
}
export function _changeHistoryStorageKey(key, newKey) {
    cache[newKey] = cache[key];
    delete cache[key];
}
export function _iterateHistoryStorages(callback) {
    for (const i in cache) {
        callback(i, cache[i]);
    }
}
MOUNT_CLASS_TO && (MOUNT_CLASS_TO.historyStorages = cache);
