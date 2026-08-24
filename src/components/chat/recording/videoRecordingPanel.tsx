import {reactive} from 'vue';
import {mountVue, type VueMountHandle} from '@/vue/bootstrap';
import VideoRecordingPanel from '@/vue/chat/VideoRecordingPanel.vue';

export type VideoRecordingMode = 'recording' | 'paused';

export type VideoRecordingPanelState = {
  mode: VideoRecordingMode | undefined,
  playing: boolean,
  progress: number
};

export type VideoRecordingPanelModel = {
  state: VideoRecordingPanelState,
  setMode(mode: VideoRecordingMode): void,
  getMode(): VideoRecordingMode | undefined,
  reset(): void,
  setPlaying(isPlaying: boolean): void,
  getIsPlaying(): boolean,
  setProgress(progress: number): void
};

export function createVideoRecordingPanelModel(): VideoRecordingPanelModel {
  const state = reactive<VideoRecordingPanelState>({
    mode: undefined,
    playing: false,
    progress: 0
  });

  return {
    state,
    setMode(mode) {
      state.mode = mode;
      if(mode === 'recording') state.playing = false;
    },
    getMode: () => state.mode,
    reset() {
      state.mode = undefined;
      state.playing = false;
      state.progress = 0;
    },
    setPlaying: (isPlaying) => state.playing = isPlaying,
    getIsPlaying: () => state.playing,
    setProgress: (progress) => state.progress = progress
  };
}

export interface VideoRecordingPanelHandle {
  element: HTMLDivElement;
  readonly previewVideo: HTMLVideoElement;
  setMode(mode: VideoRecordingMode): void;
  getMode(): VideoRecordingMode | undefined;
  startLivePreview(stream: MediaStream): void;
  reset(): void;
  setPlaying(isPlaying: boolean): void;
  getIsPlaying(): boolean;
  setProgress(progress: number): void;
  destroy(): void;
}

export function createVideoRecordingPanel(): VideoRecordingPanelHandle {
  const model = createVideoRecordingPanelModel();
  const host = document.createElement('div');
  const mountHandle: VueMountHandle = mountVue({
    component: VideoRecordingPanel,
    target: host,
    props: {state: model.state}
  });
  const element = host.firstElementChild as HTMLDivElement;
  const previewVideo = element.querySelector('.video-recording-preview') as HTMLVideoElement;

  previewVideo.muted = true;
  previewVideo.autoplay = true;
  previewVideo.playsInline = true;

  let liveToken = 0;
  let clearVideoTimer: number | undefined;

  const clearVideoReleaseTimer = () => {
    if(clearVideoTimer !== undefined) {
      window.clearTimeout(clearVideoTimer);
      clearVideoTimer = undefined;
    }
  };

  const setMode = (mode: VideoRecordingMode) => {
    clearVideoReleaseTimer();
    model.setMode(mode);
  };

  const releasePreview = () => {
    previewVideo.srcObject = null;
    if(previewVideo.src) {
      previewVideo.removeAttribute('src');
      try {
        previewVideo.load();
      } catch(e) {}
    }
  };

  const startLivePreview = (stream: MediaStream) => {
    clearVideoReleaseTimer();
    const token = ++liveToken;
    previewVideo.srcObject = stream;
    previewVideo.muted = true;
    previewVideo.play().catch(() => {});

    let safety: number | undefined;
    const reveal = () => {
      if(safety !== undefined) {
        window.clearTimeout(safety);
        safety = undefined;
      }
      if(liveToken !== token) return;
      setMode('recording');
    };

    const rvfc = previewVideo as HTMLVideoElement & {requestVideoFrameCallback?: (cb: () => void) => number};
    if(typeof rvfc.requestVideoFrameCallback === 'function') {
      rvfc.requestVideoFrameCallback(() => reveal());
    } else {
      previewVideo.addEventListener('loadeddata', reveal, {once: true});
    }
    safety = window.setTimeout(reveal, 800);
  };

  const reset = () => {
    ++liveToken;
    model.reset();
    clearVideoReleaseTimer();
    clearVideoTimer = window.setTimeout(() => {
      clearVideoTimer = undefined;
      releasePreview();
    }, 250);
  };

  return {
    element,
    get previewVideo() {
      return previewVideo;
    },
    setMode,
    getMode: model.getMode,
    startLivePreview,
    reset,
    setPlaying: model.setPlaying,
    getIsPlaying: model.getIsPlaying,
    setProgress: model.setProgress,
    destroy: () => {
      ++liveToken;
      clearVideoReleaseTimer();
      releasePreview();
      mountHandle.unmount();
      element.remove();
      host.remove();
    }
  };
}
