import appDownloadManager from '@lib/appDownloadManager';
import backend from '@backend';
import createLoopingMutedVideo from '@helpers/dom/createLoopingMutedVideo';
import clearMediaElementSource from '@helpers/dom/clearMediaElementSource';
// Overlays a looping muted video (animated avatar) on top of the media-viewer
// mover's still image, once the photo's full video variant has downloaded.
// Returns a cleanup that cancels the pending download and removes the video.
// Shared by AppMediaViewer (chat/channel avatar-change photos) and
// AppMediaViewerAvatar (peer avatars).
export default function overlayAvatarVideoOnMover(mover, photo) {
    let video;
    let cancelled = false;
    const videoSize = backend.model.media.chooseProfileVideoSize(photo, 'full');
    if (videoSize) {
        Promise.resolve(appDownloadManager.downloadMediaURL({ media: photo, thumb: videoSize })).then((url) => {
            if (cancelled || !url || !mover.isConnected)
                return;
            const container = mover.querySelector('.media-viewer-aspecter') || mover;
            video = createLoopingMutedVideo(url, 'media-viewer-avatar-video', backend.model.media.videoStartSeconds(videoSize), mover.middlewareHelper.get());
            container.append(video);
        });
    }
    return () => {
        cancelled = true;
        if (video) {
            clearMediaElementSource(video);
            video.remove();
            video = undefined;
        }
    };
}
