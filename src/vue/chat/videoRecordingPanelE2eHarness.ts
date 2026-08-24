import {createVideoRecordingPanel} from '@components/chat/recording/videoRecordingPanel';

export function mountVideoRecordingPanelE2E() {
  const panel = createVideoRecordingPanel();
  panel.element.dataset.testid = 'video-recording-panel-e2e';
  document.body.append(panel.element);

  const video = panel.previewVideo;
  video.play = () => Promise.resolve();
  let frameCallback: (() => void) | undefined;
  Object.defineProperty(video, 'requestVideoFrameCallback', {
    configurable: true,
    value: (callback: () => void) => {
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
      frameCallback?.();
    },
    pause() {
      panel.setMode('paused');
    },
    setPlaying(isPlaying: boolean) {
      panel.setPlaying(isPlaying);
    },
    setProgress(progress: number) {
      panel.setProgress(progress);
    },
    reset() {
      panel.reset();
    },
    destroy() {
      panel.destroy();
      delete (window as any).__videoRecordingPanelVueE2E;
    }
  };

  (window as any).__videoRecordingPanelVueE2E = driver;
  window.addEventListener('beforeunload', driver.destroy, {once: true});
}
