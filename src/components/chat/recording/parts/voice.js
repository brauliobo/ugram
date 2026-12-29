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
  handleRecorderStartError
} from '@components/chat/recording/parts/shared';

export const voiceRecordingMethods = {
  // Click-to-seek from the waveform. progress is 0..1 along the bars.
  // If audio hasn't been decoded yet we kick playback off at that offset.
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
    if(this.playbackAudio && this.playbackAudio.duration && !isNaN(this.playbackAudio.duration)) {
      const target = Math.max(0, Math.min(this.playbackAudio.duration, progress * this.playbackAudio.duration));
      this.playbackAudio.currentTime = target;
      this.voiceRecordingPanel?.setPlaybackProgress(progress);
      if(this.playbackAudio.paused) {
        this.playbackAudio.play().catch(() => {});
      }
      return;
    }
    // No audio yet — start playback and seek once metadata is available.
    this.startPlaybackFromSnapshot(progress);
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
    try {
      const {blob} = await opusDecodeController.decode(snapshot, false);
      const url = URL.createObjectURL(blob);
      this.playbackObjectUrl = url;
    } catch(err) {
      console.error('[ChatInput] voice playback decode error:', err);
      return;
    }
    if(!this.recordPaused) {
      // Recording was resumed while we were decoding — drop the result.
      this.playbackObjectUrl && URL.revokeObjectURL(this.playbackObjectUrl);
      this.playbackObjectUrl = undefined;
      return;
    }
    const audio = this.playbackAudio = new Audio(this.playbackObjectUrl);
    audio.preload = 'auto';
    const onTick = () => {
      if(this.playbackAudio !== audio) {
        return;
      }
      if(!audio.duration || isNaN(audio.duration)) {
        this.playbackRafId = requestAnimationFrame(onTick);
        return;
      }
      const progress = audio.currentTime / audio.duration;
      this.voiceRecordingPanel?.setPlaybackProgress(progress);
      this.voiceRecordingPanel?.setTimer(this.formatRecordingTimer(audio.currentTime * 1000));
      this.playbackRafId = requestAnimationFrame(onTick);
    };
    audio.addEventListener('play', () => {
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
      this.voiceRecordingPanel?.setPlaybackProgress(undefined);
      this.voiceRecordingPanel?.setTimer(this.formatRecordingTimer(this.recordAccumulatedMs));
      cancelAnimationFrame(this.playbackRafId);
    });
    if(seekProgress != null) {
      const seek = () => {
        if(audio.duration && !isNaN(audio.duration)) {
          audio.currentTime = Math.max(0, Math.min(audio.duration, seekProgress * audio.duration));
          this.voiceRecordingPanel?.setPlaybackProgress(seekProgress);
          audio.removeEventListener('loadedmetadata', seek);
        }
      };
      audio.addEventListener('loadedmetadata', seek);
      seek();
    }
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
        URL.revokeObjectURL(this.playbackObjectUrl);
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
      const userFull = await this.input.managers.appProfileManager.getProfile(this.input.chat.peerId.toUserId());
      if(userFull?.pFlags.voice_messages_forbidden) {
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
