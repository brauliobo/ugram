import {buildService} from './helpers';

export function createMemoryFilesService(store, _events, context) {
  const getCacheContext = (media) => {
    const url = media?.url || store.files.get(media?.id) || '';
    return Object.freeze({url, downloaded: url ? 1 : 0, type: 'image/png'});
  };

  return buildService('files', context, {
    getCacheContext,
    downloadMediaURL: ({media} = {}) => getCacheContext(media).url,
    downloadMedia: ({media} = {}) => getCacheContext(media).url,
    getPhoto: (id) => store.files.get(id)
  }, {
    peekCacheContext: getCacheContext,
    peekHasServiceWorkerDownloads: () => false,
    peekIsServiceWorkerOnline: () => false,
    peekStickerCachedThumb: () => undefined
  });
}
