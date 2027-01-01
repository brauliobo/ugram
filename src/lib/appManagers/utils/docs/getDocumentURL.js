import { getFileURL } from '@backend/fileName';
import getDocumentDownloadOptions from '@appManagers/utils/docs/getDocumentDownloadOptions';
export default function getDocumentURL(doc, { download = false, thumb, supportsHlsStreaming } = {}) {
    let type;
    if (download) {
        type = 'download';
    }
    else if (thumb) {
        type = 'thumb';
    }
    else if (supportsHlsStreaming) {
        type = 'hls';
    }
    else if (doc.supportsStreaming) {
        type = 'stream';
    }
    else {
        type = 'document';
    }
    return getFileURL(type, getDocumentDownloadOptions(doc, {
        thumb
    }));
}
