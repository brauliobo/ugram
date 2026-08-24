import type {FormatterArgument, FormatterArguments, LangPackKey} from '@lib/langPack';
import {cachedFilesStorageName, cachedVideoChunksStorageNames, watchedCachedStorageNames} from '@lib/constants';
import {
  collectCachedFilesSizes,
  collectCachedVideoStreamChunksSize,
  formatKnownCacheSize,
  getZeroedCollectedCachedFilesSizes,
  type CacheStorageReaderFactory,
  type CollectedCachedFilesSizes
} from '@components/vueTabs/storageQuotaModel';
import type {CacheStorageDbName} from '@lib/files/cacheStorage';

export type StorageQuotaConfirmationArgs = {
  titleLangKey: LangPackKey,
  descriptionLangKey: LangPackKey,
  descriptionLangArgs?: FormatterArguments
};

export type StorageQuotaState = {
  cachedFilesSizes: {
    status: 'loading' | 'ready' | 'error',
    value?: CollectedCachedFilesSizes
  },
  cachedVideoStreamChunksSize: {
    status: 'loading' | 'ready' | 'error',
    value?: number
  }
};

export type StorageQuotaController = {
  getState: () => StorageQuotaState,
  subscribe: (listener: (state: StorageQuotaState) => void) => () => void,
  load: () => Promise<void>,
  clearCachedFiles: () => Promise<void>,
  clearCachedVideoStreamChunks: () => Promise<void>,
  clearAllCachedData: () => Promise<void>,
  dispose: () => void
};

type StorageQuotaControllerOptions = {
  confirm: (args: StorageQuotaConfirmationArgs) => Promise<boolean>,
  clearCacheStoragesByNames: (names: CacheStorageDbName[]) => Promise<void>,
  createStorage?: CacheStorageReaderFactory
};

function getClearCachedFilesArgs(size: FormatterArgument | null): StorageQuotaConfirmationArgs {
  return {
    titleLangKey: 'StorageQuota.ClearCachedFiles',
    descriptionLangKey: size ? 'StorageQuota.ClearConfirmation' : 'StorageQuota.ClearConfirmationUnknown',
    descriptionLangArgs: size ? [size] : undefined
  };
}

function getClearStreamChunksArgs(size: FormatterArgument | null): StorageQuotaConfirmationArgs {
  return {
    titleLangKey: 'StorageQuota.ClearCachedStreamChunks',
    descriptionLangKey: size ? 'StorageQuota.ClearConfirmation' : 'StorageQuota.ClearConfirmationUnknown',
    descriptionLangArgs: size ? [size] : undefined
  };
}

function getClearAllArgs(): StorageQuotaConfirmationArgs {
  return {
    titleLangKey: 'StorageQuota.ClearAll',
    descriptionLangKey: 'StorageQuota.ClearAllConfirmation'
  };
}

export function createStorageQuotaController(options: StorageQuotaControllerOptions): StorageQuotaController {
  const listeners = new Set<(state: StorageQuotaState) => void>();
  const createStorage = options.createStorage;
  let state: StorageQuotaState = {
    cachedFilesSizes: {status: 'loading'},
    cachedVideoStreamChunksSize: {status: 'loading'}
  };
  let disposed = false;

  const notify = () => {
    if(disposed) return;
    listeners.forEach((listener) => listener(state));
  };

  const setFilesState = (next: StorageQuotaState['cachedFilesSizes']) => {
    state = {...state, cachedFilesSizes: next};
    notify();
  };

  const setStreamState = (next: StorageQuotaState['cachedVideoStreamChunksSize']) => {
    state = {...state, cachedVideoStreamChunksSize: next};
    notify();
  };

  const load = async() => {
    setFilesState({status: 'loading'});
    setStreamState({status: 'loading'});

    await Promise.all([
      collectCachedFilesSizes(createStorage).then((value) => {
        if(!disposed) setFilesState({status: 'ready', value});
      }, () => {
        if(!disposed) setFilesState({status: 'error'});
      }),
      collectCachedVideoStreamChunksSize(createStorage).then((value) => {
        if(!disposed) setStreamState({status: 'ready', value});
      }, () => {
        if(!disposed) setStreamState({status: 'error'});
      })
    ]);
  };

  const clearCachedFiles = async() => {
    const size = state.cachedFilesSizes.status === 'ready' ? formatKnownCacheSize(state.cachedFilesSizes.value?.totalSize) : null;
    if(!await options.confirm(getClearCachedFilesArgs(size))) return;

    setFilesState({status: 'ready', value: getZeroedCollectedCachedFilesSizes()});
    await options.clearCacheStoragesByNames([cachedFilesStorageName]);
    if(disposed) return;
    try {
      setFilesState({status: 'ready', value: await collectCachedFilesSizes(createStorage)});
    } catch{
      setFilesState({status: 'error'});
    }
  };

  const clearCachedVideoStreamChunks = async() => {
    const size = state.cachedVideoStreamChunksSize.status === 'ready' ? formatKnownCacheSize(state.cachedVideoStreamChunksSize.value) : null;
    if(!await options.confirm(getClearStreamChunksArgs(size))) return;

    setStreamState({status: 'ready', value: 0});
    await options.clearCacheStoragesByNames(cachedVideoChunksStorageNames);
    if(disposed) return;
    try {
      setStreamState({status: 'ready', value: await collectCachedVideoStreamChunksSize(createStorage)});
    } catch{
      setStreamState({status: 'error'});
    }
  };

  const clearAllCachedData = async() => {
    if(!await options.confirm(getClearAllArgs())) return;

    setFilesState({status: 'ready', value: getZeroedCollectedCachedFilesSizes()});
    setStreamState({status: 'ready', value: 0});
    await options.clearCacheStoragesByNames(watchedCachedStorageNames);
    if(disposed) return;

    const [cachedFilesSizes, cachedVideoStreamChunksSize] = await Promise.allSettled([
      collectCachedFilesSizes(createStorage),
      collectCachedVideoStreamChunksSize(createStorage)
    ]);
    if(cachedFilesSizes.status === 'fulfilled') setFilesState({status: 'ready', value: cachedFilesSizes.value});
    else setFilesState({status: 'error'});
    if(cachedVideoStreamChunksSize.status === 'fulfilled') setStreamState({status: 'ready', value: cachedVideoStreamChunksSize.value});
    else setStreamState({status: 'error'});
  };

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
