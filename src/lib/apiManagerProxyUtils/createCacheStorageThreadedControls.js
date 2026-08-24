var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import CacheStorageController from '@lib/files/cacheStorage';
import { logger } from '@lib/logger';
const log = logger('createCacheStorageThreadedControls');
export function createCacheStorageThreadedControls({ apiManagerProxy }) {
    const invokeServiceWorkerIfAvailable = (method, names) => {
        const serviceMessagePort = apiManagerProxy.serviceMessagePort;
        if (!serviceMessagePort) {
            return Promise.resolve();
        }
        return serviceMessagePort.invoke(method, names);
    };
    const disableCacheStoragesOnAllThreads = (names) => __awaiter(this, void 0, void 0, function* () {
        CacheStorageController.temporarilyToggleByNames(names, false);
        yield Promise.all([
            apiManagerProxy.invoke('disableCacheStoragesByNames', names),
            invokeServiceWorkerIfAvailable('disableCacheStoragesByNames', names)
        ]);
    });
    const enableCacheStoragesOnAllThreads = (names) => __awaiter(this, void 0, void 0, function* () {
        CacheStorageController.temporarilyToggleByNames(names, true);
        yield Promise.all([
            apiManagerProxy.invoke('enableCacheStoragesByNames', names),
            invokeServiceWorkerIfAvailable('enableCacheStoragesByNames', names)
        ]);
    });
    const resetCacheStoragesOnAllThreads = (names) => __awaiter(this, void 0, void 0, function* () {
        CacheStorageController.resetOpenStoragesByNames(names);
        yield Promise.all([
            apiManagerProxy.invoke('resetOpenCacheStoragesByNames', names),
            invokeServiceWorkerIfAvailable('resetOpenCacheStoragesByNames', names)
        ]);
    });
    const clearCacheStoragesByNames = (names) => __awaiter(this, void 0, void 0, function* () {
        log('clearCacheStoragesByNames', names);
        yield disableCacheStoragesOnAllThreads(names);
        yield CacheStorageController.clearStoragesByNames(names);
        yield resetCacheStoragesOnAllThreads(names);
        yield enableCacheStoragesOnAllThreads(names);
        log('finished clearCacheStoragesByNames', names);
    });
    return {
        disableCacheStoragesOnAllThreads,
        enableCacheStoragesOnAllThreads,
        resetCacheStoragesOnAllThreads,
        clearCacheStoragesByNames
    };
}
