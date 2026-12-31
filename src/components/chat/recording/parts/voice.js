import opusDecodeController from '@lib/opusDecodeController';
import VoiceWaveformAnalyser from '@helpers/voiceWaveformAnalyser';
import LiveWaveformAnalyser from '@helpers/voiceRecorder/liveWaveformAnalyser';
import {appSettings} from '@stores/appSettings';
import {toastNew} from '@components/toast';
import blurActiveElement from '@helpers/dom/blurActiveElement';
import {fastRaf} from '@helpers/schedulers';
import appMediaPlaybackController from '@components/appMediaPlaybackController';
import toHHMMSS from '@helpers/string/toHHMMSS';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import {
  attachRecordingDismissGuards,
  checkCanStartRecording,
  formatTrimmedDuration,
  getTrimBoundsSec,
  handleRecorderStartError
} from '@components/chat/recording/parts/shared';
import backend from '@backend';

export const voiceRecordingMethods = {
  getVoicePreviewDurationSec() {
    if(this.playbackAudio && this.playbackAudio.duration && isFinite(this.playbackAudio.duration)) {
      return this.playbackAudio.duration;
    }
    return this.recordAccumulatedMs / 1000;
  },

  updateVoiceTrimTimer() {
    const totalSec = this.getVoicePreviewDurationSec();
    const bounds = getTrimBoundsSec(this.getTrimRange(), totalSec);
    if(bounds.isTrimmed) {
      this.voiceRecordingPanel?.setTimer(formatTrimmedDuration(bounds.durationSec));
    } else {
      this.voiceRecordingPanel?.setTimer(this.formatRecordingTimer(this.recordAccumulatedMs));
    }
  },

  onVoiceTrimRangeChanged(normalized, activeEdge) {
    if(!this.playbackAudio || !this.playbackAudio.duration || isNaN(this.playbackAudio.duration)) {
      this.updateVoiceTrimTimer();
      return;
    }
    const audio = this.playbackAudio;
    const bounds = getTrimBoundsSec(normalized, audio.duration);
    if(activeEdge === 'start' && audio.currentTime < bounds.startSec) {
      audio.currentTime = bounds.startSec;
    } else if(activeEdge === 'end' && audio.currentTime > bounds.endSec) {
      audio.currentTime = Math.max(bounds.startSec, bounds.endSec);
    } else if(audio.currentTime < bounds.startSec || audio.currentTime > bounds.endSec) {
      audio.currentTime = Math.max(bounds.startSec, Math.min(bounds.endSec, audio.currentTime));
    }
    const progress = audio.duration > 0 ? audio.currentTime / audio.duration : 0;
    this.voiceRecordingPanel?.setPlaybackProgress(progress);
    if(audio.paused) {
      this.updateVoiceTrimTimer();
    } else if(bounds.isTrimmed) {
      this.voiceRecordingPanel?.setTimer(
        formatTrimmedDuration(Math.max(0, audio.currentTime - bounds.startSec))
      );
    }
  },

  // Click-to-seek from the waveform. progress is 0..1 along the bars.
  // Clamped to the active trim range [startRatio, endRatio].
  onPlaybackSeek(progress) {
    if(!this.recordPaused) {
      return;
    }
    // The shared voice panel's waveform seek is wired to this; for a video
    // recording it should scrub the round-video preview instead of audio.
    if(this.recordingType === 'video') {
      this.onVideoPlaybackSeek(progress);
      return;
    }
    const trim = this.getTrimRange();
    const clampedProgress = Math.max(trim.startRatio, Math.min(trim.endRatio, progress));
    if(this.playbackAudio && this.playbackAudio.duration && !isNaN(this.playbackAudio.duration)) {
      const target = Math.max(
        0,
        Math.min(this.playbackAudio.duration, clampedProgress * this.playbackAudio.duration)
      );
      this.playbackAudio.currentTime = target;
      this.voiceRecordingPanel?.setPlaybackProgress(clampedProgress);
      if(this.playbackAudio.paused) {
        this.playbackAudio.play().catch(() => {});
      }
      return;
    }
    // No audio yet — start playback and seek once metadata is available.
    this.startPlaybackFromSnapshot(clampedProgress);
  },

  async startPlaybackFromSnapshot(seekProgress) {
    if(!this.recorder || typeof this.recorder.getSnapshot !== 'function') {
      return;
    }
    const snapshot = this.recorder.getSnapshot();
    if(!snapshot || !snapshot.length) {
      return;
    }
    // Tear down any prior playback before decoding the fresh snapshot.
    this.stopPlayback();
    const urlScope = this.getPlaybackUrlScope();
    try {
      const {blob} = await opusDecodeController.decode(snapshot, false);
      const url = urlScope.create(blob);
      this.playbackObjectUrl = url;
    } catch(err) {
      console.error('[ChatInput] voice playback decode error:', err);
      return;
    }
    if(!this.recordPaused) {
      // Recording was resumed while we were decoding — drop the result.
      if(this.playbackObjectUrl) {
        urlScope.release(this.playbackObjectUrl);
        this.playbackObjectUrl = undefined;
      }
      return;
    }
    const audio = this.playbackAudio = new Audio(this.playbackObjectUrl);
    audio.preload = 'auto';

    const enforcePlaybackRange = () => {
      if(this.playbackAudio !== audio || !audio.duration || isNaN(audio.duration)) {
        return false;
      }
      const bounds = getTrimBoundsSec(this.getTrimRange(), audio.duration);
      if(audio.currentTime < bounds.startSec - 0.02) {
        audio.currentTime = bounds.startSec;
      }
      if(bounds.endSec > bounds.startSec && audio.currentTime >= bounds.endSec) {
        audio.pause();
        audio.currentTime = bounds.startSec;
        this.voiceRecordingPanel?.setPlaying(false);
        this.voiceRecordingPanel?.setPlaybackProgress(bounds.isTrimmed ? bounds.startRatio : undefined);
        this.updateVoiceTrimTimer();
        cancelAnimationFrame(this.playbackRafId);
        return true;
      }
      const progress = audio.currentTime / audio.duration;
      this.voiceRecordingPanel?.setPlaybackProgress(progress);
      if(bounds.isTrimmed) {
        this.voiceRecordingPanel?.setTimer(
          formatTrimmedDuration(Math.max(0, audio.currentTime - bounds.startSec))
        );
      } else {
        this.voiceRecordingPanel?.setTimer(this.formatRecordingTimer(audio.currentTime * 1000));
      }
      return false;
    };

    const onTick = () => {
      if(this.playbackAudio !== audio) {
        return;
      }
      if(!audio.duration || isNaN(audio.duration)) {
        this.playbackRafId = requestAnimationFrame(onTick);
        return;
      }
      if(enforcePlaybackRange()) {
        return;
      }
      this.playbackRafId = requestAnimationFrame(onTick);
    };

    audio.addEventListener('timeupdate', () => {
      enforcePlaybackRange();
    });
    audio.addEventListener('play', () => {
      if(audio.duration && !isNaN(audio.duration)) {
        const bounds = getTrimBoundsSec(this.getTrimRange(), audio.duration);
        if(audio.currentTime < bounds.startSec || audio.currentTime >= bounds.endSec - 0.03) {
          audio.currentTime = bounds.startSec;
        }
      }
      this.voiceRecordingPanel?.setPlaying(true);
      cancelAnimationFrame(this.playbackRafId);
      this.playbackRafId = requestAnimationFrame(onTick);
    });
    audio.addEventListener('pause', () => {
      this.voiceRecordingPanel?.setPlaying(false);
      cancelAnimationFrame(this.playbackRafId);
    });
    audio.addEventListener('ended', () => {
      this.voiceRecordingPanel?.setPlaying(false);
      const trim = this.getTrimRange();
      this.voiceRecordingPanel?.setPlaybackProgress(trim.isTrimmed ? trim.startRatio : undefined);
      this.updateVoiceTrimTimer();
      cancelAnimationFrame(this.playbackRafId);
    });

    const applyInitialPosition = () => {
      if(!audio.duration || isNaN(audio.duration)) {
        return;
      }
      const bounds = getTrimBoundsSec(this.getTrimRange(), audio.duration);
      const targetProgress = seekProgress != null ?
        Math.max(bounds.startRatio, Math.min(bounds.endRatio, seekProgress)) :
        bounds.startRatio;
      audio.currentTime = Math.max(
        bounds.startSec,
        Math.min(bounds.endSec, targetProgress * audio.duration)
      );
      this.voiceRecordingPanel?.setPlaybackProgress(targetProgress);
      audio.removeEventListener('loadedmetadata', applyInitialPosition);
    };
    audio.addEventListener('loadedmetadata', applyInitialPosition);
    applyInitialPosition();

    audio.play().catch((err) => {
      console.error('[ChatInput] voice playback play() error:', err);
      this.stopPlayback();
    });
  },

  formatRecordingTimer(totalMs) {
    const seconds = totalMs / 1000;
    const ms = totalMs % 1000;
    return toHHMMSS(seconds) + ',' + ('00' + Math.round(ms / 10)).slice(-2);
  },

  // The loop pauses (returns without re-scheduling) when recording is paused
  // so we don't burn ~60 rAFs per second writing the same string to the DOM —
  // resume() restarts it from onPauseToggleClick.
  startRecordingTimerLoop() {
    const r = () => {
      if(!this.active || this.recordPaused) {
        return;
      }
      const elapsed = this.getRecordingElapsedMs();
      const formatted = this.formatRecordingTimer(elapsed);
      if(!this.voiceRecordingPanel?.getIsPlaying()) {
        this.voiceRecordingPanel?.setTimer(formatted);
      }
      fastRaf(r);
    };
    r();
  },

  stopPlayback() {
    if(this.playbackRafId) {
      cancelAnimationFrame(this.playbackRafId);
      this.playbackRafId = undefined;
    }
    if(this.playbackAudio) {
      try {
        this.playbackAudio.pause();
      } catch(err) {
        void err;
      }
      this.playbackAudio.src = '';
      this.playbackAudio = undefined;
    }
    if(this.playbackObjectUrl) {
      try {
        (this.playbackUrlScope || this.getPlaybackUrlScope?.())?.release(this.playbackObjectUrl);
      } catch(err) {
        void err;
      }
      this.playbackObjectUrl = undefined;
    }
    this.voiceRecordingPanel?.setPlaying(false);
    this.voiceRecordingPanel?.setPlaybackProgress(undefined);
  },

  async startVoiceRecording() {
    const isAnyChat = this.input.chat.peerId.isAnyChat();
    if(!(await checkCanStartRecording(this))) {
      return;
    }
    this.input.chatInput.classList.add('is-locked');
    blurActiveElement();
    let restricted = false;
    if(!isAnyChat) {
      const userFull = await backend.profile.getProfile(this.input.chat.peerId.toUserId());
      if(backend.model.peer.isVoiceMessagesForbidden(userFull)) {
        toastNew({
          langPackKey: 'Chat.SendVoice.PrivacyError',
          langPackArguments: [await wrapPeerTitle({peerId: this.input.chat.peerId})]
        });
        restricted = true;
      }
    }
    if(restricted) {
      this.input.chatInput.classList.remove('is-locked');
      return;
    }
    this.recordingType = 'voice';
    const microphoneId = appSettings.callDevices?.microphoneId;
    if(this.recorder.setMicrophoneId) {
      this.recorder.setMicrophoneId(microphoneId);
    } else if(this.recorder.config) {
      this.recorder.config.mediaTrackConstraints = microphoneId ? {deviceId: {exact: microphoneId}} : true;
    }
    this.recorder.start().then(() => {
      this.releaseMediaPlayback = appMediaPlaybackController.setSingleMedia();
      this.recordCanceled = false;
      this.recordPaused = false;
      this.recordAccumulatedMs = 0;
      this.resetTrimRange();
      this.setRecording(true);
      this.voiceRecordingPanel?.setMode('recording');
      this.voiceRecordingPanel?.clearPeaks();
      opusDecodeController.setKeepAlive(true);
      attachRecordingDismissGuards(this);
      this.recordStartTime = Date.now();
      const sourceNode = this.recorder.sourceNode;
      this.waveformAnalyser = new VoiceWaveformAnalyser(sourceNode);
      this.liveWaveformAnalyser = new LiveWaveformAnalyser(sourceNode);
      this.liveWaveformAnalyser.onpeak = (peak) => {
        this.voiceRecordingPanel?.pushPeak(peak);
      };
      this.startRecordingTimerLoop();
    }).catch((e) => {
      handleRecorderStartError(this, e, 'Recorder');
    });
  }
};
