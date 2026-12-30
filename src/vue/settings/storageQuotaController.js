import {
  cachedFilesStorageName,
  cachedVideoChunksStorageNames,
  watchedCachedStorageNames
} from '@lib/constants';
import {
  collectCachedFilesSizes,
  collectCachedVideoStreamChunksSize,
  formatKnownCacheSize,
  getZeroedCollectedCachedFilesSizes
} from '@components/vueTabs/storageQuotaModel';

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
    cachedFilesSizes: {status: 'loading'},
    cachedVideoStreamChunksSize: {status: 'loading'}
  };
  let disposed = false;

  const notify = () => {
    if(disposed)
      return;
    listeners.forEach(listener => listener(state));
  };
  const setFilesState = next => {
    state = {...state, cachedFilesSizes: next};
    notify();
  };
  const setStreamState = next => {
    state = {...state, cachedVideoStreamChunksSize: next};
    notify();
  };

  const load = async() => {
    if(state.cachedFilesSizes.status !== 'ready') {
      setFilesState({status: 'loading'});
    }
    if(state.cachedVideoStreamChunksSize.status !== 'ready') {
      setStreamState({status: 'loading'});
    }
    await Promise.all([
      collectCachedFilesSizes(createStorage).then((value) => {
        if(!disposed)
          setFilesState({status: 'ready', value});
      }, () => {
        if(!disposed && state.cachedFilesSizes.status !== 'ready')
          setFilesState({status: 'error'});
      }),
      collectCachedVideoStreamChunksSize(createStorage).then((value) => {
        if(!disposed)
          setStreamState({status: 'ready', value});
      }, () => {
        if(!disposed && state.cachedVideoStreamChunksSize.status !== 'ready')
          setStreamState({status: 'error'});
      })
    ]);
  };

  const clearCachedFiles = async() => {
    const size = state.cachedFilesSizes.status === 'ready' ?
      formatKnownCacheSize(state.cachedFilesSizes.value?.totalSize) : null;
    if(!await options.confirm(getClearCachedFilesArgs(size)))
      return;

    setFilesState({status: 'ready', value: getZeroedCollectedCachedFilesSizes()});
    await options.clearCacheStoragesByNames([cachedFilesStorageName]);
    if(disposed)
      return;
    try {
      setFilesState({status: 'ready', value: await collectCachedFilesSizes(createStorage)});
    }
    catch{
      setFilesState({status: 'error'});
    }
  };

  const clearCachedVideoStreamChunks = async() => {
    const size = state.cachedVideoStreamChunksSize.status === 'ready' ?
      formatKnownCacheSize(state.cachedVideoStreamChunksSize.value) : null;
    if(!await options.confirm(getClearStreamChunksArgs(size)))
      return;

    setStreamState({status: 'ready', value: 0});
    await options.clearCacheStoragesByNames(cachedVideoChunksStorageNames);
    if(disposed)
      return;
    try {
      setStreamState({status: 'ready', value: await collectCachedVideoStreamChunksSize(createStorage)});
    }
    catch{
      setStreamState({status: 'error'});
    }
  };

  const clearAllCachedData = async() => {
    if(!await options.confirm(getClearAllArgs()))
      return;

    setFilesState({status: 'ready', value: getZeroedCollectedCachedFilesSizes()});
    setStreamState({status: 'ready', value: 0});
    await options.clearCacheStoragesByNames(watchedCachedStorageNames);
    if(disposed)
      return;

    const [cachedFilesSizes, cachedVideoStreamChunksSize] = await Promise.allSettled([
      collectCachedFilesSizes(createStorage),
      collectCachedVideoStreamChunksSize(createStorage)
    ]);
    setFilesState(cachedFilesSizes.status === 'fulfilled' ?
      {status: 'ready', value: cachedFilesSizes.value} : {status: 'error'});
    setStreamState(cachedVideoStreamChunksSize.status === 'fulfilled' ?
      {status: 'ready', value: cachedVideoStreamChunksSize.value} : {status: 'error'});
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
    dispose() {
      disposed = true;
      listeners.clear();
    }
  };
}
