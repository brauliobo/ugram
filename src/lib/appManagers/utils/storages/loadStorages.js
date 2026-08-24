var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { recordPromiseBound } from '@helpers/recordPromise';
import { logger } from '@lib/logger';
import noop from '@helpers/noop';
/**
 * Will start loading storages before getting the state from the main thread \
 * In case of migration, will refetch the storages, because storages were modified
 */
export default function loadStorages(accountNumber, storages, resetStoragesPromise, refetching) {
    return __awaiter(this, void 0, void 0, function* () {
        const recordPromise = recordPromiseBound(logger('STORAGES-LOADER-' + accountNumber));
        const storagesKeys = Object.keys(storages);
        const storagesPromises = storagesKeys.map((key) => {
            const promise = storages[key].getAll();
            return recordPromise(promise, 'storage ' + key);
        });
        const storagesResults = {};
        const arr = yield Promise.all(storagesPromises);
        for (let i = 0, length = storagesKeys.length; i < length; ++i) {
            storagesResults[storagesKeys[i]] = arr[i];
        }
        arr.splice(0, storagesKeys.length);
        // * will reset storages before setting the new state
        const { storages: resetStorages, refetch, callback } = yield resetStoragesPromise;
        if (refetch && !refetching) {
            return loadStorages(accountNumber, storages, resetStoragesPromise, true);
        }
        if (resetStorages.size) {
            const preserved = {};
            for (const [key, preserve] of resetStorages) {
                const promises = preserve.map((id) => storages[key].get('' + id)); // important: need string here, not a number
                preserved[key] = Promise.all(promises);
            }
            yield Promise.all(Object.values(preserved)).catch(noop);
            const clearPromises = [];
            for (const [key] of resetStorages) {
                storagesResults[key].length = 0;
                clearPromises.push(storages[key].clear());
            }
            yield Promise.all(clearPromises).catch(noop);
            const preservePromises = [];
            for (const [key, preserve] of resetStorages) {
                const preservedValues = yield preserved[key];
                for (let i = 0; i < preserve.length; ++i) {
                    const value = preservedValues[i];
                    storagesResults[key].push(value);
                    preservePromises.push(storages[key].set({ [preserve[i]]: value }));
                }
            }
            yield Promise.all(preservePromises).catch(noop);
            resetStorages.clear();
        }
        yield callback();
        return storagesResults;
    });
}
// let promise: ReturnType<typeof loadStoragesInner>;
// export default function loadStorages(storages: StoragesStorages, resetStoragesPromise: ResetStoragesPromise) {
//   return promise ??= loadStoragesInner(storages, resetStoragesPromise);
// }
