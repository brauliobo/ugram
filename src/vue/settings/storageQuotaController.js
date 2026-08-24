var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { cachedFilesStorageName, cachedVideoChunksStorageNames, watchedCachedStorageNames } from '@lib/constants';
import { collectCachedFilesSizes, collectCachedVideoStreamChunksSize, formatKnownCacheSize, getZeroedCollectedCachedFilesSizes } from '@components/vueTabs/storageQuotaModel';
function getClearCachedFilesArgs(size) {
    return {
        titleLangKey: 'StorageQuota.ClearCachedFiles',
        descriptionLangKey: size ? 'StorageQuota.ClearConfirmation' : 'StorageQuota.ClearConfirmationUnknown',
        descriptionLangArgs: size ? [size] : undefined
    };
}
function getClearStreamChunksArgs(size) {
    return {
        titleLangKey: 'StorageQuota.ClearCachedStreamChunks',
        descriptionLangKey: size ? 'StorageQuota.ClearConfirmation' : 'StorageQuota.ClearConfirmationUnknown',
        descriptionLangArgs: size ? [size] : undefined
    };
}
function getClearAllArgs() {
    return {
        titleLangKey: 'StorageQuota.ClearAll',
        descriptionLangKey: 'StorageQuota.ClearAllConfirmation'
    };
}
export function createStorageQuotaController(options) {
    const listeners = new Set();
    const createStorage = options.createStorage;
    let state = {
        cachedFilesSizes: { status: 'loading' },
        cachedVideoStreamChunksSize: { status: 'loading' }
    };
    let disposed = false;
    const notify = () => {
        if (disposed)
            return;
        listeners.forEach((listener) => listener(state));
    };
    const setFilesState = (next) => {
        state = Object.assign(Object.assign({}, state), { cachedFilesSizes: next });
        notify();
    };
    const setStreamState = (next) => {
        state = Object.assign(Object.assign({}, state), { cachedVideoStreamChunksSize: next });
        notify();
    };
    const load = () => __awaiter(this, void 0, void 0, function* () {
        setFilesState({ status: 'loading' });
        setStreamState({ status: 'loading' });
        yield Promise.all([
            collectCachedFilesSizes(createStorage).then((value) => {
                if (!disposed)
                    setFilesState({ status: 'ready', value });
            }, () => {
                if (!disposed)
                    setFilesState({ status: 'error' });
            }),
            collectCachedVideoStreamChunksSize(createStorage).then((value) => {
                if (!disposed)
                    setStreamState({ status: 'ready', value });
            }, () => {
                if (!disposed)
                    setStreamState({ status: 'error' });
            })
        ]);
    });
    const clearCachedFiles = () => __awaiter(this, void 0, void 0, function* () {
        var _a;
        const size = state.cachedFilesSizes.status === 'ready' ? formatKnownCacheSize((_a = state.cachedFilesSizes.value) === null || _a === void 0 ? void 0 : _a.totalSize) : null;
        if (!(yield options.confirm(getClearCachedFilesArgs(size))))
            return;
        setFilesState({ status: 'ready', value: getZeroedCollectedCachedFilesSizes() });
        yield options.clearCacheStoragesByNames([cachedFilesStorageName]);
        if (disposed)
            return;
        try {
            setFilesState({ status: 'ready', value: yield collectCachedFilesSizes(createStorage) });
        }
        catch (_b) {
            setFilesState({ status: 'error' });
        }
    });
    const clearCachedVideoStreamChunks = () => __awaiter(this, void 0, void 0, function* () {
        const size = state.cachedVideoStreamChunksSize.status === 'ready' ? formatKnownCacheSize(state.cachedVideoStreamChunksSize.value) : null;
        if (!(yield options.confirm(getClearStreamChunksArgs(size))))
            return;
        setStreamState({ status: 'ready', value: 0 });
        yield options.clearCacheStoragesByNames(cachedVideoChunksStorageNames);
        if (disposed)
            return;
        try {
            setStreamState({ status: 'ready', value: yield collectCachedVideoStreamChunksSize(createStorage) });
        }
        catch (_a) {
            setStreamState({ status: 'error' });
        }
    });
    const clearAllCachedData = () => __awaiter(this, void 0, void 0, function* () {
        if (!(yield options.confirm(getClearAllArgs())))
            return;
        setFilesState({ status: 'ready', value: getZeroedCollectedCachedFilesSizes() });
        setStreamState({ status: 'ready', value: 0 });
        yield options.clearCacheStoragesByNames(watchedCachedStorageNames);
        if (disposed)
            return;
        const [cachedFilesSizes, cachedVideoStreamChunksSize] = yield Promise.allSettled([
            collectCachedFilesSizes(createStorage),
            collectCachedVideoStreamChunksSize(createStorage)
        ]);
        if (cachedFilesSizes.status === 'fulfilled')
            setFilesState({ status: 'ready', value: cachedFilesSizes.value });
        else
            setFilesState({ status: 'error' });
        if (cachedVideoStreamChunksSize.status === 'fulfilled')
            setStreamState({ status: 'ready', value: cachedVideoStreamChunksSize.value });
        else
            setStreamState({ status: 'error' });
    });
    const dispose = () => {
        disposed = true;
        listeners.clear();
    };
    return {
        getState: () => state,
        subscribe(listener) {
            listeners.add(listener);
            return () => listeners.delete(listener);
        },
        load,
        clearCachedFiles,
        clearCachedVideoStreamChunks,
        clearAllCachedData,
        dispose
    };
}
