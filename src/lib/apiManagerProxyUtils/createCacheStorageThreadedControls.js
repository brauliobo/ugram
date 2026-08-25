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
    const disableCacheStoragesOnAllThreads = async (names) => {
        CacheStorageController.temporarilyToggleByNames(names, false);
        await Promise.all([
            apiManagerProxy.invoke('disableCacheStoragesByNames', names),
            invokeServiceWorkerIfAvailable('disableCacheStoragesByNames', names)
        ]);
    };
    const enableCacheStoragesOnAllThreads = async (names) => {
        CacheStorageController.temporarilyToggleByNames(names, true);
        await Promise.all([
            apiManagerProxy.invoke('enableCacheStoragesByNames', names),
            invokeServiceWorkerIfAvailable('enableCacheStoragesByNames', names)
        ]);
    };
    const resetCacheStoragesOnAllThreads = async (names) => {
        CacheStorageController.resetOpenStoragesByNames(names);
        await Promise.all([
            apiManagerProxy.invoke('resetOpenCacheStoragesByNames', names),
            invokeServiceWorkerIfAvailable('resetOpenCacheStoragesByNames', names)
        ]);
    };
    const clearCacheStoragesByNames = async (names) => {
        log('clearCacheStoragesByNames', names);
        await disableCacheStoragesOnAllThreads(names);
        await CacheStorageController.clearStoragesByNames(names);
        await resetCacheStoragesOnAllThreads(names);
        await enableCacheStoragesOnAllThreads(names);
        log('finished clearCacheStoragesByNames', names);
    };
    return {
        disableCacheStoragesOnAllThreads,
        enableCacheStoragesOnAllThreads,
        resetCacheStoragesOnAllThreads,
        clearCacheStoragesByNames
    };
}
