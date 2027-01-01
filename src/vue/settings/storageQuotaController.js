import {changeMediaFolder, mediaHost, mediaStore} from '@lib/files/mediaStore';
import {cachedFilesStorageName, cachedVideoChunksStorageNames} from '@lib/constants';
import {formatCacheSize} from '@components/vueTabs/storageQuotaModel';

export function createStorageQuotaController(options) {
  const listeners = new Set();
  const host = mediaHost();
  let state = {};

  async function load() {
    try {
      const [stats, info] = await Promise.all([mediaStore({action: 'stats'}), host?.('info')]);
      state = {
        ...info,
        cachedFilesSizes: {status: 'ready', value: stats},
        cachedVideoStreamChunksSize: {status: 'ready', value: stats.streamSize}
      };
    } catch(error) {
      console.error(error);
      state = {cachedFilesSizes: {status: 'error'}, cachedVideoStreamChunksSize: {status: 'error'}};
    }
    listeners.forEach(listener => listener(state));
  }

  async function clear(size, run, titleLangKey = 'StorageQuota.ClearCachedFiles') {
    if(!await options.confirm({
      titleLangKey,
      descriptionLangKey: size ? 'StorageQuota.ClearConfirmation' : 'StorageQuota.ClearConfirmationUnknown',
      descriptionLangArgs: size ? [formatCacheSize(size)] : undefined
    })) return;
    await run();
    await load();
  }

  const clearCachedFiles = category => {
    const stats = state.cachedFilesSizes?.value;
    const size = category ? stats?.collectedSizeByTypes[category] : stats?.totalSize;
    if(category) return clear(size, () => mediaStore({action: 'clear', category}));
    return clear(size - stats?.streamSize, () => options.clearCacheStoragesByNames([cachedFilesStorageName, 'cachedBackgrounds']));
  };

  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    load,
    clearCachedFiles,
    clearAllCachedData: () => clear(state.cachedFilesSizes.value?.totalSize,
      () => mediaStore({action: 'clear'}), 'StorageQuota.ClearAll'),
    clearCachedVideoStreamChunks: () => clear(state.cachedVideoStreamChunksSize.value,
      () => options.clearCacheStoragesByNames(cachedVideoChunksStorageNames), 'StorageQuota.ClearCachedStreamChunks'),
    clearPartition: ({size, mode}) => clear(size, () => host('clearPartition', mode)),
    openFolder: () => host('open'),
    async changeFolder(progress) {
      try {
        await changeMediaFolder(progress);
      } finally {
        await load();
      }
    },
    dispose: () => listeners.clear()
  };
}
