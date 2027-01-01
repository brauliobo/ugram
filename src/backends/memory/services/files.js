import {buildService} from './helpers';

export function createMemoryCacheReader(store) {
  return (media) => {
    const url = media?.url || store.files.get(media?.id) || '';
    return Object.freeze({url, downloaded: url ? 1 : 0, type: media?.mimeType});
  };
}

export function createMemoryFilesService(store, _events, context) {
  const getCacheContext = createMemoryCacheReader(store);

  return buildService(context, {
    getMediaUrl: ({media} = {}) => getCacheContext(media).url,
    download: ({media, output} = {}) => (output === 'void' ? undefined : getCacheContext(media).url)
  });
}
