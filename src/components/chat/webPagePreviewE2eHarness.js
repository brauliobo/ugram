var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import appDownloadManager from '@lib/appDownloadManager';
import apiManagerProxy from '@lib/apiManagerProxy';
import wrapPhoto from '@components/wrappers/photo';
import backend from '@backend';
const THUMBNAIL_DATA_URL = 'data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=';
export function renderWebPagePreviewE2E() {
    return __awaiter(this, void 0, void 0, function* () {
        const preview = document.createElement('div');
        preview.className = 'webpage';
        preview.dataset.testid = 'web-page-preview-e2e';
        document.body.append(preview);
        const photo = {
            _: 'photo',
            pFlags: {},
            id: 1,
            access_hash: 2,
            file_reference: [],
            date: 0,
            sizes: [{ _: 'photoSize', type: 'm', w: 320, h: 180, size: 1 }],
            dc_id: 1
        };
        const size = photo.sizes[0];
        const originalDownloadMediaURL = appDownloadManager.downloadMediaURL;
        const originalGetCacheContext = apiManagerProxy.getCacheContext;
        let onlyCache;
        appDownloadManager.downloadMediaURL = ((options) => {
            onlyCache = options.onlyCache;
            return Promise.resolve(THUMBNAIL_DATA_URL);
        });
        apiManagerProxy.getCacheContext = () => ({
            downloaded: 0,
            url: '',
            type: size.type
        });
        try {
            const result = yield wrapPhoto({
                photo,
                container: preview,
                size,
                withoutPreloader: true,
                noThumb: true
            });
            yield result.loadPromises.full;
        }
        finally {
            appDownloadManager.downloadMediaURL = originalDownloadMediaURL;
            apiManagerProxy.getCacheContext = originalGetCacheContext;
        }
        preview.dataset.downloadMode = onlyCache === undefined ? 'full' : 'cache-only';
        return preview;
    });
}
