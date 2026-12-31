import { THUMB_TYPE_FULL } from '@appManagers/constants';
import getImageFromStrippedThumb from '@helpers/getImageFromStrippedThumb';
import apiManagerProxy from '@lib/apiManagerProxy';
import backend from '@backend';
import {PhotoSizeKind} from '@backend/model';
export default function getMediaThumbIfNeeded({ photo, cacheContext, useBlur, ignoreCache, onlyStripped }) {
    const isVideo = ['video', 'gif'].includes(photo.type);
    if (!cacheContext.downloaded || isVideo || ignoreCache) {
        if (backend.model.media.isDocument(photo) &&
            cacheContext.downloaded &&
            !ignoreCache &&
            (!isVideo || cacheContext.type !== THUMB_TYPE_FULL)) {
            return null;
        }
        const sizes = photo.sizes || photo.thumbs;
        const length = sizes === null || sizes === void 0 ? void 0 : sizes.length;
        if (!length) {
            return null;
        }
        let currentSizeIndex = -1;
        if (!onlyStripped)
            for (let i = length - 1; i >= 0; --i) {
                const size = sizes[i];
                if (size.type === cacheContext.type) {
                    currentSizeIndex = i;
                }
                else if (currentSizeIndex) {
                    const cacheContext = apiManagerProxy.getCacheContext(photo, size.type);
                    if (cacheContext.downloaded) {
                        return getImageFromStrippedThumb(photo, size, false, cacheContext.url);
                    }
                }
            }
        const thumb = sizes.find((size) => backend.model.media.photoSizeKind(size) === PhotoSizeKind.STRIPPED);
        if (thumb && ('bytes' in thumb)) {
            return getImageFromStrippedThumb(photo, thumb, useBlur);
        }
    }
    return null;
}
