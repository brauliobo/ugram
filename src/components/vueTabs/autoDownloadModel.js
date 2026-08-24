export const AUTO_DOWNLOAD_PEER_OPTIONS = [
    { key: 'contacts', label: 'AutodownloadContacts' },
    { key: 'private', label: 'AutodownloadPrivateChats' },
    { key: 'groups', label: 'AutodownloadGroupChats' },
    { key: 'channels', label: 'AutodownloadChannels' }
];
export const AUTO_DOWNLOAD_KIND_TITLES = {
    photo: 'AutoDownloadPhotosTitle',
    video: 'AutoDownloadVideosTitle',
    file: 'AutoDownloadFilesTitle'
};
export const AUTO_DOWNLOAD_FILE_SIZE_MIN = 512 * 1024;
export const AUTO_DOWNLOAD_FILE_SIZE_MAX = 20 * 1024 * 1024;
const AUTO_DOWNLOAD_FILE_SIZE_RANGE = AUTO_DOWNLOAD_FILE_SIZE_MAX - AUTO_DOWNLOAD_FILE_SIZE_MIN;
export function setAutoDownloadPeerType(settings, key, enabled) {
    return Object.assign(Object.assign({}, settings), { [key]: enabled });
}
export function getAutoDownloadFileSizeProgress(sizeMax) {
    return Math.sqrt(Math.sqrt((sizeMax - AUTO_DOWNLOAD_FILE_SIZE_MIN) / AUTO_DOWNLOAD_FILE_SIZE_RANGE));
}
export function getAutoDownloadFileSize(progress) {
    return (Math.pow(progress, 4) * AUTO_DOWNLOAD_FILE_SIZE_RANGE + AUTO_DOWNLOAD_FILE_SIZE_MIN) | 0;
}
