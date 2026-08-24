import {Photo, PhotoSize} from '@layer';
import appDownloadManager from '@lib/appDownloadManager';
import apiManagerProxy from '@lib/apiManagerProxy';
import wrapPhoto from '@components/wrappers/photo';

const THUMBNAIL_DATA_URL = 'data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=';

export async function renderWebPagePreviewE2E() {
  const preview = document.createElement('div');
  preview.className = 'webpage';
  preview.dataset.testid = 'web-page-preview-e2e';
  document.body.append(preview);

  const photo: Photo.photo = {
    _: 'photo',
    pFlags: {},
    id: 1,
    access_hash: 2,
    file_reference: [],
    date: 0,
    sizes: [{_: 'photoSize', type: 'm', w: 320, h: 180, size: 1}],
    dc_id: 1
  };
  const size = photo.sizes[0] as PhotoSize.photoSize;
  const originalDownloadMediaURL = appDownloadManager.downloadMediaURL;
  const originalGetCacheContext = apiManagerProxy.getCacheContext;
  let onlyCache: boolean | undefined;

  appDownloadManager.downloadMediaURL = ((options) => {
    onlyCache = options.onlyCache;
    return Promise.resolve(THUMBNAIL_DATA_URL) as ReturnType<typeof originalDownloadMediaURL>;
  }) as typeof originalDownloadMediaURL;
  apiManagerProxy.getCacheContext = () => ({
    downloaded: 0,
    url: '',
    type: size.type
  });

  try {
    const result = await wrapPhoto({
      photo,
      container: preview,
      size,
      withoutPreloader: true,
      noThumb: true
    });
    await result.loadPromises.full;
  } finally {
    appDownloadManager.downloadMediaURL = originalDownloadMediaURL;
    apiManagerProxy.getCacheContext = originalGetCacheContext;
  }

  preview.dataset.downloadMode = onlyCache === undefined ? 'full' : 'cache-only';
  return preview;
}
