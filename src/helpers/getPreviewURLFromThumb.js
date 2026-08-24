// import appDownloadManager from "@lib/appManagers/appDownloadManager";
import getPreviewURLFromBytes from '@helpers/bytes/getPreviewURLFromBytes';
export default function getPreviewURLFromThumb(photo, thumb, isSticker = false) {
    // const cacheContext = appDownloadManager.getCacheContext(photo, thumb.type);
    // return cacheContext.url || (cacheContext.url = getPreviewURLFromBytes(thumb.bytes, isSticker));
    return getPreviewURLFromBytes(thumb.bytes, isSticker);
}
