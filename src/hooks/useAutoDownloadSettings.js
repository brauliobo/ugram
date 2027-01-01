import backend from '@backend';

export default function useAutoDownloadSettings(peer, appSettings) {
    let type;
    let photoSizeMax = 0, videoSizeMax = 0, fileSizeMax = 0;
    if(peer && backend.supports('files.autoDownload') && !backend.model.privacy.isAutoDownloadDisabled(appSettings.autoDownloadNew)) {
        if (backend.model.peer.isUser(peer)) {
            if (backend.model.peer.isContact(peer)) {
                type = 'contacts';
            }
            else {
                type = 'private';
            }
        }
        else if (backend.model.peer.isBroadcast(peer)) {
            type = 'channels';
        }
        else {
            type = 'groups';
        }
        const limits = backend.model.privacy.autoDownloadLimits(appSettings.autoDownloadNew);
        if (appSettings.autoDownload.photo[type])
            photoSizeMax = limits.photoSize;
        if (appSettings.autoDownload.video[type])
            videoSizeMax = limits.videoSize;
        if (appSettings.autoDownload.file[type])
            fileSizeMax = limits.fileSize;
    }
    return {
        photo: photoSizeMax,
        video: videoSizeMax,
        file: fileSizeMax
    };
}
