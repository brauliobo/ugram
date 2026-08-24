import tabId from '@config/tabId';
let uploadId = 0;
export default function getFileNameForUpload(file) {
    let fileName;
    const mimeType = file === null || file === void 0 ? void 0 : file.type;
    if (mimeType) { // the same like apiFileName in appMessagesManager for upload!
        const ext = `${tabId}_${uploadId++}.${mimeType.split('/')[1]}`;
        if (['image/jpeg', 'image/png', 'image/bmp'].indexOf(mimeType) >= 0) {
            fileName = 'photo' + ext;
        }
        else if (mimeType.indexOf('audio/') === 0 || ['video/ogg'].indexOf(mimeType) >= 0) {
            fileName = 'audio' + ext;
        }
        else if (mimeType.indexOf('video/') === 0) {
            fileName = 'video' + ext;
        }
        else {
            fileName = 'document' + ext;
        }
    }
    else {
        fileName = `upload-${tabId}_${uploadId++}`;
    }
    return fileName;
}
