export default function useAutoDownloadSettings(peer, appSettings) {
    let type;
    let photoSizeMax = 0, videoSizeMax = 0, fileSizeMax = 0;
    if (!appSettings.autoDownloadNew.pFlags.disabled && peer) {
        if (peer._ === 'user') {
            if (peer.pFlags.contact) {
                type = 'contacts';
            }
            else {
                type = 'private';
            }
        }
        else if (peer.pFlags.broadcast) {
            type = 'channels';
        }
        else {
            type = 'groups';
        }
        if (appSettings.autoDownload.photo[type])
            photoSizeMax = appSettings.autoDownloadNew.photo_size_max;
        if (appSettings.autoDownload.video[type])
            videoSizeMax = appSettings.autoDownloadNew.video_size_max;
        if (appSettings.autoDownload.file[type])
            fileSizeMax = appSettings.autoDownloadNew.file_size_max;
    }
    return {
        photo: photoSizeMax,
        video: videoSizeMax,
        file: fileSizeMax
    };
}
