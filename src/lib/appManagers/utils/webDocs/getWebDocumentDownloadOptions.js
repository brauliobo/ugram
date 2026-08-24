import getWebFileDownloadOptions from '@appManagers/utils/webFiles/getWebFileDownloadOptions';
export default function getWebDocumentDownloadOptions(webDocument) {
    const downloadOptions = getWebFileDownloadOptions({
        _: 'inputWebFileLocation',
        access_hash: webDocument.access_hash,
        url: webDocument.url
    });
    downloadOptions.size = webDocument.size;
    downloadOptions.mimeType = webDocument.mime_type;
    return downloadOptions;
}
