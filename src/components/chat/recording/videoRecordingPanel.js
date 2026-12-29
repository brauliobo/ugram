import {reactive} from 'vue';
import {mountVueRegion, VueRegionMode} from '@/vue';
import VideoRecordingPanel from '@/vue/chat/VideoRecordingPanel.vue';
import clamp from '@helpers/number/clamp';
import TrimOverlay from '@components/chat/voiceRecording/trimOverlay';
import {
  DEFAULT_MIN_TRIM_SPAN_RATIO,
  isTrimRangeActive,
  normalizeTrimRange
} from '@helpers/audio/trimAudioBlob';
import {formatTrimmedDuration} from '@components/chat/recording/parts/trimUtils';
import '@components/chat/recording/videoRecordingTrim.scss';

export function createVideoRecordingPanelModel() {
  const state = reactive({
    mode: undefined,
    playing: false,
    progress: 0,
    trimStart: 0,
    trimEnd: 1,
    duration: 0
  });
  return {
    state,
    setMode(mode) {
      state.mode = mode;
      if(mode === 'recording') {
        state.playing = false;
        state.trimStart = 0;
        state.trimEnd = 1;
      }
    },
    getMode: () => state.mode,
    reset() {
      state.mode = undefined;
      state.playing = false;
      state.progress = 0;
      state.trimStart = 0;
      state.trimEnd = 1;
      state.duration = 0;
    },
    setPlaying: (isPlaying) => state.playing = isPlaying,
    getIsPlaying: () => state.playing,
    setProgress: (progress) => state.progress = progress,
    setDuration(durationSec) {
      state.duration = Number.isFinite(durationSec) && durationSec > 0 ? durationSec : 0;
    },
    getDuration: () => state.duration,
    setTrimRange(startRatio, endRatio, minSpanRatio = DEFAULT_MIN_TRIM_SPAN_RATIO) {
      const normalized = normalizeTrimRange(startRatio, endRatio, minSpanRatio);
      state.trimStart = normalized.startRatio;
      state.trimEnd = normalized.endRatio;
      return normalized;
    },
    getTrimRange() {
      return {
        startRatio: state.trimStart,
        endRatio: state.trimEnd,
        isTrimmed: isTrimRangeActive(state.trimStart, state.trimEnd)
      };
    }
  };
}

export function createVideoRecordingPanel(opts = {}) {
  const model = createVideoRecordingPanelModel();
  const host = document.createElement('div');
  const mountHandle = mountVueRegion({
    component: VideoRecordingPanel,
    target: host,
    props: {state: model.state},
    mode: VueRegionMode.PURE_VAPOR
  });
  const element = host.firstElementChild;
  element.classList.add('video-recording-stage--has-trim');
  const previewVideo = element.querySelector('.video-recording-preview');
  previewVideo.muted = true;
  previewVideo.autoplay = true;
  previewVideo.playsInline = true;

  let minSpanRatio = DEFAULT_MIN_TRIM_SPAN_RATIO;
  const trimBarEl = document.createElement('div');
  trimBarEl.classList.add('video-recording-trim-bar');

  const trimTrackEl = document.createElement('div');
  trimTrackEl.classList.add('video-recording-trim-track');

  const trimPlayheadEl = document.createElement('div');
  trimPlayheadEl.classList.add('video-recording-trim-playhead');

  const trimDurationEl = document.createElement('span');
  trimDurationEl.classList.add('video-recording-trim-duration');
  trimDurationEl.textContent = '0:00';

  const syncDurationLabel = () => {
    const startSec = model.state.trimStart * model.state.duration;
    const endSec = model.state.trimEnd * model.state.duration;
    const trimmedSec = Math.max(0, endSec - startSec);
    trimDurationEl.textContent = formatTrimmedDuration(trimmedSec);
    trimBarEl.dataset.trimStart = startSec.toFixed(2);
    trimBarEl.dataset.trimEnd = endSec.toFixed(2);
  };

  const trimOverlay = new TrimOverlay({
    classPrefix: 'video-recording',
    containerEl: trimTrackEl,
    minSpanRatio,
    startLabel: 'Trim video start',
    endLabel: 'Trim video end',
    onTrimChange: (range) => {
      model.setTrimRange(range.startRatio, range.endRatio, minSpanRatio);
      syncDurationLabel();
      opts.onTrimChange?.(range);
    }
  });

  const onTrackClick = (e) => {
    if(model.getMode() !== 'paused' || !opts.onSeek) {
      return;
    }
    if(e.target?.closest?.('.video-recording-trim-handle')) {
      return;
    }
    const rect = trimTrackEl.getBoundingClientRect();
    if(rect.width <= 0) {
      return;
    }
    const rawProgress = clamp((e.clientX - rect.left) / rect.width, 0, 1);
    const range = model.getTrimRange();
    const clamped = clamp(rawProgress, range.startRatio, range.endRatio);
    opts.onSeek(clamped);
  };
  trimTrackEl.addEventListener('click', onTrackClick);

  trimTrackEl.append(trimPlayheadEl, trimOverlay.element);
  trimBarEl.append(trimTrackEl, trimDurationEl);
  element.append(trimBarEl);

  let liveToken = 0;
  let clearVideoTimer;
  const clearVideoReleaseTimer = () => {
    if(clearVideoTimer !== undefined) {
      window.clearTimeout(clearVideoTimer);
      clearVideoTimer = undefined;
    }
  };

  const setMode = (mode) => {
    clearVideoReleaseTimer();
    model.setMode(mode);
    const isPaused = mode === 'paused';
    trimBarEl.classList.toggle('video-recording-trim-bar--visible', isPaused);
    trimOverlay.setEnabled(isPaused);
    if(mode === 'recording') {
      trimOverlay.reset({silent: true});
      trimPlayheadEl.classList.remove('video-recording-trim-playhead--visible');
    }
    syncDurationLabel();
  };

  const setProgress = (progress) => {
    model.setProgress(progress);
    const clamped = clamp(Number.isFinite(progress) ? progress : 0, 0, 1);
    trimPlayheadEl.style.left = `${(clamped * 100).toFixed(3)}%`;
    trimPlayheadEl.classList.toggle(
      'video-recording-trim-playhead--visible',
      model.getMode() === 'paused' && Number.isFinite(progress)
    );
  };

  const setDuration = (durationSec) => {
    model.setDuration(durationSec);
    syncDurationLabel();
  };

  const setTrimMinSpanRatio = (ratio) => {
    minSpanRatio = clamp(
      Number.isFinite(ratio) ? ratio : DEFAULT_MIN_TRIM_SPAN_RATIO,
      1e-4,
      1
    );
    trimOverlay.setMinSpanRatio(minSpanRatio);
    const range = trimOverlay.getRange();
    model.setTrimRange(range.startRatio, range.endRatio, minSpanRatio);
    syncDurationLabel();
  };

  const setTrimRange = (startRatio, endRatio, options = {}) => {
    const range = trimOverlay.setRange(startRatio, endRatio, options);
    model.setTrimRange(range.startRatio, range.endRatio, minSpanRatio);
    syncDurationLabel();
    return range;
  };

  const resetTrimRange = ({silent = true} = {}) => {
    return setTrimRange(0, 1, {silent});
  };

  const releasePreview = () => {
    previewVideo.srcObject = null;
    if(previewVideo.src) {
      previewVideo.removeAttribute('src');
      try {
        previewVideo.load();
      } catch(e) {
        void e;
      }
    }
  };

  const startLivePreview = (stream) => {
    clearVideoReleaseTimer();
    const token = ++liveToken;
    previewVideo.srcObject = stream;
    previewVideo.muted = true;
    previewVideo.play().catch(() => {});
    let safety;
    const reveal = () => {
      if(safety !== undefined) {
        window.clearTimeout(safety);
        safety = undefined;
      }
      if(liveToken !== token) {
        return;
      }
      setMode('recording');
    };
    const rvfc = previewVideo;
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
    trimOverlay.setEnabled(false);
    trimOverlay.reset({silent: true});
    trimBarEl.classList.remove('video-recording-trim-bar--visible');
    trimPlayheadEl.classList.remove('video-recording-trim-playhead--visible');
    syncDurationLabel();
    clearVideoReleaseTimer();
    clearVideoTimer = window.setTimeout(() => {
      clearVideoTimer = undefined;
      releasePreview();
    }, 250);
  };

  return {
    element,
    trimBarEl,
    trimTrackEl,
    trimDurationEl,
    trimOverlay,
    get previewVideo() {
      return previewVideo;
    },
    setMode,
    getMode: model.getMode,
    startLivePreview,
    reset,
    setPlaying: model.setPlaying,
    getIsPlaying: model.getIsPlaying,
    setProgress,
    setDuration,
    getDuration: model.getDuration,
    setTrimMinSpanRatio,
    setTrimRange,
    getTrimRange: model.getTrimRange,
    resetTrimRange,
    destroy: () => {
      ++liveToken;
      clearVideoReleaseTimer();
      trimTrackEl.removeEventListener('click', onTrackClick);
      trimOverlay.destroy();
      trimBarEl.remove();
      releasePreview();
      mountHandle.unmount();
      element.remove();
      host.remove();
    }
  };
}
