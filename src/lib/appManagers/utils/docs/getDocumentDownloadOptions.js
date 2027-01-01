import getDocumentInputFileLocation from '@appManagers/utils/docs/getDocumentInputFileLocation';
export default function getDocumentDownloadOptions(doc, { thumb, queueId, onlyCache } = {}) {
    const inputFileLocation = getDocumentInputFileLocation(doc, thumb === null || thumb === void 0 ? void 0 : thumb.type);
    let mimeType;
    if ((thumb === null || thumb === void 0 ? void 0 : thumb._) === 'photoSize') {
        mimeType = doc.sticker ? 'image/webp' : (doc.mime_type.startsWith('image/') ? doc.mime_type : 'image/jpeg');
    }
    else {
        mimeType = doc.mime_type || 'application/octet-stream';
    }
    const original = doc.attributes.find(attr => attr._ === 'documentAttributeFilename');
    return {
        dcId: doc.dc_id,
        location: inputFileLocation,
        size: thumb ? thumb.size : doc.size,
        mimeType,
        mediaKind: doc.type,
        fileName: doc.file_name,
        originalName: thumb ? undefined : original?.file_name || '',
        queueId,
        onlyCache
    };
}
