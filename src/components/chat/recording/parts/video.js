import VoiceWaveformAnalyser from '@helpers/voiceWaveformAnalyser';
import LiveWaveformAnalyser from '@helpers/voiceRecorder/liveWaveformAnalyser';
import {appSettings} from '@stores/appSettings';
import {toastNew} from '@components/toast';
import blurActiveElement from '@helpers/dom/blurActiveElement';
import {fastRaf} from '@helpers/schedulers';
import appMediaPlaybackController from '@components/appMediaPlaybackController';
import {createPosterFromMedia} from '@helpers/createPoster';
import {
  VIDEO_RECORD_MAX_MS,
  attachRecordingDismissGuards,
  checkCanStartRecording,
  computeMinTrimSpanRatio,
  formatTrimmedDuration,
  getTrimBoundsSec,
  handleRecorderStartError
} from '@components/chat/recording/parts/shared';

export const videoRecordingMethods = {
  updateVideoTrimTimer() {
    const dur = this.getVideoPreviewDurationSec();
    const bounds = getTrimBoundsSec(this.getTrimRange(), dur);
    if(bounds.isTrimmed) {
      this.voiceRecordingPanel?.setTimer(formatTrimmedDuration(bounds.durationSec));
    } else {
      this.voiceRecordingPanel?.setTimer(this.formatRecordingTimer(this.recordAccumulatedMs));
    }
  },

  onVideoTrimRangeChanged(normalized, activeEdge) {
    const video = this.videoRecordingPanel?.previewVideo;
    const dur = this.getVideoPreviewDurationSec();
    if(!video || video.srcObject || !video.src || !dur) {
      this.updateVideoTrimTimer();
      return;
    }
    const bounds = getTrimBoundsSec(normalized, dur);
    if(activeEdge === 'start' && video.currentTime < bounds.startSec) {
      video.currentTime = bounds.startSec;
    } else if(activeEdge === 'end' && video.currentTime > bounds.endSec) {
      video.currentTime = Math.max(bounds.startSec, bounds.endSec);
    } else if(video.currentTime < bounds.startSec || video.currentTime > bounds.endSec) {
      video.currentTime = Math.max(bounds.startSec, Math.min(bounds.endSec, video.currentTime));
    }
    const progress = Math.max(0, Math.min(1, video.currentTime / dur));
    this.voiceRecordingPanel?.setPlaybackProgress(progress);
    this.videoRecordingPanel?.setProgress(progress);
    if(video.paused) {
      this.updateVideoTrimTimer();
    } else if(bounds.isTrimmed) {
      this.voiceRecordingPanel?.setTimer(
        formatTrimmedDuration(Math.max(0, video.currentTime - bounds.startSec))
      );
    }
  },

  onVideoPauseToggleClick() {
    if(!this.videoRecorder) {
      return;
    }
    if(this.recordPaused) {
      if(this.videoLimitReached) {
        toastNew({langPackKey: 'Chat.Input.Record.VideoLimitReached'});
        return;
      }
      this.stopVideoPlayback();
      this.resetTrimRange();
      this.videoRecorder.resume();
      this.recordPaused = false;
      this.recordStartTime = Date.now();
      this.voiceRecordingPanel?.setMode('recording');
      this.voiceRecordingPanel?.setSeekable(false);
      this.liveWaveformAnalyser?.setPaused(false);
      this.waveformAnalyser?.setPaused(false);
      this.videoRecordingPanel?.startLivePreview(this.videoRecorder.stream);
      this.startVideoRecordingTimerLoop();
    } else {
      this.recordAccumulatedMs += Date.now() - this.recordStartTime;
      this.recordPaused = true;
      this.liveWaveformAnalyser?.setPaused(true);
      this.waveformAnalyser?.setPaused(true);
      const fullPeaks = this.waveformAnalyser?.getCurrentPeaks();
      if(fullPeaks && fullPeaks.length) {
        this.voiceRecordingPanel?.setPeaks(fullPeaks);
      }
      const minSpanRatio = computeMinTrimSpanRatio(this.recordAccumulatedMs);
      this.voiceRecordingPanel?.setTrimMinSpanRatio(minSpanRatio);
      this.videoRecordingPanel?.setTrimMinSpanRatio(minSpanRatio);
      this.videoRecordingPanel?.setDuration(this.recordAccumulatedMs / 1000);
      this.voiceRecordingPanel?.setMode('paused');
      this.voiceRecordingPanel?.setPlaybackProgress(undefined);
      this.voiceRecordingPanel?.setSeekable(true);
      this.videoRecordingPanel?.setMode('paused');
      Promise.resolve(this.videoRecorder.pause()).catch(() => {});
    }
  },

  onVideoPlayToggleClick() {
    if(!this.videoRecordingPanel || !this.videoRecorder) {
      return;
    }
    const video = this.videoRecordingPanel.previewVideo;
    if(!video.srcObject && video.src) {
      if(video.paused) {
        const dur = this.getVideoPreviewDurationSec();
        const bounds = getTrimBoundsSec(this.getTrimRange(), dur);
        if(dur > 0 && (video.currentTime < bounds.startSec || video.currentTime >= bounds.endSec - 0.03)) {
          video.currentTime = bounds.startSec;
        }
        video.play().catch(() => {});
      } else {
        video.pause();
      }
      return;
    }
    this.startVideoPlaybackFromSnapshot();
  },

  getVideoPreviewDurationSec() {
    const video = this.videoRecordingPanel?.previewVideo;
    if(video && video.duration && isFinite(video.duration)) {
      return video.duration;
    }
    return this.recordAccumulatedMs / 1000;
  },

  startVideoPlaybackFromSnapshot(seekProgress) {
    const snapshot = this.videoRecorder?.getSnapshot();
    if(!snapshot || !snapshot.size || !this.videoRecordingPanel) {
      return;
    }
    this.stopVideoPlayback();
    this.videoPlaybackObjectUrl = this.getPlaybackUrlScope().create(snapshot);
    const video = this.videoRecordingPanel.previewVideo;
    video.srcObject = null;
    video.muted = false;
    video.volume = 1;
    video.removeAttribute('muted');
    video.loop = false;
    video.src = this.videoPlaybackObjectUrl;
    const setPlaying = (p) => {
      this.videoRecordingPanel?.setPlaying(p);
      this.voiceRecordingPanel?.setPlaying(p);
    };
    const syncAndConstrainLoop = () => {
      const dur = this.getVideoPreviewDurationSec();
      if(!dur) {
        return;
      }
      const bounds = getTrimBoundsSec(this.getTrimRange(), dur);
      if(video.currentTime < bounds.startSec - 0.02) {
        video.currentTime = bounds.startSec;
      } else if(bounds.endSec > bounds.startSec && video.currentTime >= bounds.endSec - 0.02) {
        video.currentTime = bounds.startSec;
      }
      const progress = Math.max(0, Math.min(1, video.currentTime / dur));
      this.voiceRecordingPanel?.setPlaybackProgress(progress);
      this.videoRecordingPanel?.setProgress(progress);
      if(bounds.isTrimmed) {
        this.voiceRecordingPanel?.setTimer(
          formatTrimmedDuration(Math.max(0, video.currentTime - bounds.startSec))
        );
      } else {
        this.voiceRecordingPanel?.setTimer(this.formatRecordingTimer(video.currentTime * 1000));
      }
    };
    const tick = () => {
      if(this.videoPlaybackRafId === undefined) {
        return;
      }
      syncAndConstrainLoop();
      this.videoPlaybackRafId = requestAnimationFrame(tick);
    };
    const startTick = () => {
      if(this.videoPlaybackRafId === undefined) {
        this.videoPlaybackRafId = requestAnimationFrame(tick);
      }
    };
    const stopTick = () => {
      if(this.videoPlaybackRafId !== undefined) {
        cancelAnimationFrame(this.videoPlaybackRafId);
        this.videoPlaybackRafId = undefined;
      }
    };
    const applyInitialPosition = () => {
      const dur = this.getVideoPreviewDurationSec();
      if(!dur) {
        return;
      }
      this.videoRecordingPanel?.setDuration(dur);
      const bounds = getTrimBoundsSec(this.getTrimRange(), dur);
      const targetProgress = seekProgress != null ?
        Math.max(bounds.startRatio, Math.min(bounds.endRatio, seekProgress)) :
        bounds.startRatio;
      video.currentTime = Math.max(bounds.startSec, Math.min(bounds.endSec, targetProgress * dur));
      this.voiceRecordingPanel?.setPlaybackProgress(targetProgress);
      this.videoRecordingPanel?.setProgress(targetProgress);
    };
    video.onloadedmetadata = () => {
      applyInitialPosition();
    };
    video.ontimeupdate = () => {
      syncAndConstrainLoop();
    };
    video.onplay = () => {
      setPlaying(true);
      startTick();
    };
    video.onpause = () => {
      setPlaying(false);
      stopTick();
    };
    video.onended = () => {
      if(!this.recordPaused || this.recordingType !== 'video') {
        setPlaying(false);
        stopTick();
        return;
      }
      const dur = this.getVideoPreviewDurationSec();
      const bounds = getTrimBoundsSec(this.getTrimRange(), dur);
      video.currentTime = bounds.startSec;
      this.voiceRecordingPanel?.setPlaybackProgress(bounds.startRatio);
      this.videoRecordingPanel?.setProgress(bounds.startRatio);
      video.play().catch(() => {
        setPlaying(false);
        stopTick();
        this.updateVideoTrimTimer();
      });
    };
    applyInitialPosition();
    video.play().catch(() => {
      this.stopVideoPlayback();
    });
  },

  stopVideoPlayback() {
    if(this.videoPlaybackRafId !== undefined) {
      cancelAnimationFrame(this.videoPlaybackRafId);
      this.videoPlaybackRafId = undefined;
    }
    if(!this.videoRecordingPanel) {
      return;
    }
    const video = this.videoRecordingPanel.previewVideo;
    try {
      video.pause();
    } catch(err) {
      void err;
    }
    video.onloadedmetadata = null;
    video.ontimeupdate = null;
    video.onplay = null;
    video.onpause = null;
    video.onended = null;
    video.muted = true;
    if(this.videoPlaybackObjectUrl) {
      try {
        (this.playbackUrlScope || this.getPlaybackUrlScope?.())?.release(this.videoPlaybackObjectUrl);
      } catch(err) {
        void err;
      }
      this.videoPlaybackObjectUrl = undefined;
    }
    if(video.src) {
      video.removeAttribute('src');
      try {
        video.load();
      } catch(err) {
        void err;
      }
    }
    this.videoRecordingPanel.setPlaying(false);
    this.voiceRecordingPanel?.setPlaying(false);
  },

  startVideoRecordingTimerLoop() {
    const r = () => {
      if(!this.active || this.recordPaused || this.recordingType !== 'video') {
        return;
      }
      const elapsed = this.getRecordingElapsedMs();
      if(elapsed >= VIDEO_RECORD_MAX_MS) {
        this.reachVideoLimit();
        return;
      }
      if(!this.voiceRecordingPanel?.getIsPlaying()) {
        this.voiceRecordingPanel?.setTimer(this.formatRecordingTimer(elapsed));
      }
      this.videoRecordingPanel?.setProgress(elapsed / VIDEO_RECORD_MAX_MS);
      fastRaf(r);
    };
    r();
  },

  reachVideoLimit() {
    if(this.videoLimitReached) {
      return;
    }
    this.videoLimitReached = true;
    this.videoRecordingPanel?.setProgress(1);
    this.onVideoPauseToggleClick();
    this.voiceRecordingPanel?.setTimer(this.formatRecordingTimer(VIDEO_RECORD_MAX_MS));
  },

  async startVideoRecording() {
    if(!this.videoRecorder) {
      return;
    }
    if(!(await checkCanStartRecording(this))) {
      return;
    }
    this.input.chatInput.classList.add('is-locked');
    blurActiveElement();
    this.recordingType = 'video';
    this.videoRecorder.setDeviceIds(appSettings.callDevices?.cameraId, appSettings.callDevices?.microphoneId);
    try {
      await this.videoRecorder.start();
    } catch(e) {
      handleRecorderStartError(this, e, 'VideoRecorder');
      return;
    }
    this.releaseMediaPlayback = appMediaPlaybackController.setSingleMedia();
    this.recordCanceled = false;
    this.recordPaused = false;
    this.recordAccumulatedMs = 0;
    this.videoLimitReached = false;
    this.resetTrimRange();
    this.setRecording(true);
    this.voiceRecordingPanel?.setMode('recording');
    this.voiceRecordingPanel?.clearPeaks();
    this.ensureVideoRecordingPanel?.();
    this.videoRecordingPanel?.setProgress(0);
    this.videoRecordingPanel?.startLivePreview(this.videoRecorder.stream);
    this.setupVideoWaveform();
    attachRecordingDismissGuards(this, 'video-recording-stage');
    this.recordStartTime = Date.now();
    this.startVideoRecordingTimerLoop();
  },

  setupVideoWaveform() {
    if(!this.videoRecorder?.stream || !this.voiceRecordingPanel) {
      return;
    }
    const audioTracks = this.videoRecorder.stream.getAudioTracks();
    if(!audioTracks.length) {
      return;
    }
    try {
      this.videoAudioContext = new AudioContext();
      if(this.videoAudioContext.state === 'suspended') {
        this.videoAudioContext.resume().catch(() => {});
      }
      this.videoWaveformStream = new MediaStream([audioTracks[0].clone()]);
      const source = this.videoAudioContext.createMediaStreamSource(this.videoWaveformStream);
      this.waveformAnalyser = new VoiceWaveformAnalyser(source);
      this.liveWaveformAnalyser = new LiveWaveformAnalyser(source);
      this.liveWaveformAnalyser.onpeak = (peak) => {
        if(this.recordingType === 'video') {
          this.voiceRecordingPanel?.pushPeak(peak);
        }
      };
    } catch(e) {
      console.error('[ChatInput] video waveform setup error:', e);
    }
  },

  teardownVideoWaveform() {
    this.teardownLiveWaveform();
    if(this.waveformAnalyser) {
      this.waveformAnalyser.finish();
      this.waveformAnalyser = undefined;
    }
    if(this.videoWaveformStream) {
      this.videoWaveformStream.getTracks().forEach((t) => t.stop());
      this.videoWaveformStream = undefined;
    }
    if(this.videoAudioContext) {
      const ctx = this.videoAudioContext;
      this.videoAudioContext = undefined;
      if(ctx.state !== 'closed') {
        ctx.close().catch(() => {});
      }
    }
  },

  async captureVideoPoster() {
    const v = this.videoRecordingPanel?.previewVideo;
    if(!v || !v.videoWidth || !v.videoHeight) {
      return undefined;
    }
    try {
      const poster = await createPosterFromMedia(v);
      if(!poster?.blob) {
        return undefined;
      }
      return {blob: poster.blob, size: poster.size};
    } catch(err) {
      void err;
      return undefined;
    }
  },

  onVideoPlaybackSeek(progress) {
    const video = this.videoRecordingPanel?.previewVideo;
    if(!video) {
      return;
    }
    const trim = this.getTrimRange();
    const clampedProgress = Math.max(trim.startRatio, Math.min(trim.endRatio, progress));
    const seekTo = () => {
      const dur = this.getVideoPreviewDurationSec();
      if(!dur) {
        return;
      }
      video.currentTime = Math.max(0, Math.min(dur, clampedProgress * dur));
      this.voiceRecordingPanel?.setPlaybackProgress(clampedProgress);
      this.videoRecordingPanel?.setProgress(clampedProgress);
    };
    if(video.srcObject || !video.src) {
      this.startVideoPlaybackFromSnapshot(clampedProgress);
      return;
    }
    seekTo();
    if(video.paused) {
      video.play().catch(() => {});
    }
  }
};
