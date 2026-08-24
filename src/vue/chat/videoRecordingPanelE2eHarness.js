import { createVideoRecordingPanel } from '@components/chat/recording/videoRecordingPanel';
export function mountVideoRecordingPanelE2E() {
    const panel = createVideoRecordingPanel();
    panel.element.dataset.testid = 'video-recording-panel-e2e';
    document.body.append(panel.element);
    const video = panel.previewVideo;
    video.play = () => Promise.resolve();
    let frameCallback;
    Object.defineProperty(video, 'requestVideoFrameCallback', {
        configurable: true,
        value: (callback) => {
            frameCallback = callback;
            return 1;
        }
    });
    const stream = new MediaStream();
    const driver = {
        start() {
            panel.startLivePreview(stream);
        },
        reveal() {
            frameCallback === null || frameCallback === void 0 ? void 0 : frameCallback();
        },
        pause() {
            panel.setMode('paused');
        },
        setPlaying(isPlaying) {
            panel.setPlaying(isPlaying);
        },
        setProgress(progress) {
            panel.setProgress(progress);
        },
        reset() {
            panel.reset();
        },
        destroy() {
            panel.destroy();
            delete window.__videoRecordingPanelVueE2E;
        }
    };
    window.__videoRecordingPanelVueE2E = driver;
    window.addEventListener('beforeunload', driver.destroy, { once: true });
}
