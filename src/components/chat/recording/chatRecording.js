// ChatRecording — the voice + round-video-note recording collaborator extracted
// out of ChatInput. Owns all recording state (recorders, waveform analysers, the
// voice + video panels, playback, pre-send trim ranges) and every method that
// drives a recording session. ChatInput keeps the send button / input row and
// delegates the recording branches here.
import {getAppWindow, getOverlayRoot} from '@helpers/appWindow';
import {ChatType} from '@components/chat/chatType';
import opusDecodeController from '@lib/opusDecodeController';
import NativeVoiceRecorder, {isNativeVoiceRecorderSupported} from '@helpers/voiceRecorder/nativeVoiceRecorder';
import NativeVideoRecorder, {isNativeVideoRecorderSupported} from '@helpers/videoRecorder/nativeVideoRecorder';
import VoiceRecordingPanel from '@components/chat/voiceRecording/voiceRecordingPanel';
import {createVideoRecordingPanel} from '@components/chat/recording/videoRecordingPanel';
import {toastNew} from '@components/toast';
import appNavigationController from '@components/appNavigationController';
import findUpClassName from '@helpers/dom/findUpClassName';
import {attachClickEvent} from '@helpers/dom/clickEvent';
import contextMenuController from '@helpers/contextMenuController';
import createContextMenu from '@helpers/dom/createContextMenu';
import cancelEvent from '@helpers/dom/cancelEvent';
import {ObjectURLScope} from '@helpers/objectUrl';
import {normalizeTrimRange} from '@helpers/audio/trimAudioBlob';
import {
  applyVoiceTrimBeforeSend,
  computeMinTrimSpanRatio,
  getTrimBoundsSec,
  trimVideoRecording
} from '@components/chat/recording/parts/trimUtils';
import {
  RECORD_MIN_TIME,
  cleanupRecordingGuards,
  prepareRecordingSendingParams
} from '@components/chat/recording/parts/shared';
import {voiceRecordingMethods} from '@components/chat/recording/parts/voice';
import {videoRecordingMethods} from '@components/chat/recording/parts/video';
import backend from '@backend';

function reportTrimFailure(error) {
  console.error('Recording trim failed', error);
  toastNew({langPackKey: 'Error.AnError'});
}

export default class ChatRecording {
  constructor(input) {
    this.input = input;
    this.active = false;
    this.recordingType = 'voice';
    this.recordPaused = false;
    this.recordCanceled = false;
    this.recordStartTime = 0;
    this.recordAccumulatedMs = 0;
    this.videoLimitReached = false;
    this.isStartingRecording = false;
    this.recordModeLongPressed = false;
    this.trimRange = {startRatio: 0, endRatio: 1, isTrimmed: false};
    this.playbackUrlScope = undefined;
    this.clearRecordPressGesture = () => {};
    this.recordPressTimer = 0;
    this.onCancelRecordClick = (e) => {
      if(e) {
        cancelEvent(e);
      }
      this.recordCanceled = true;
      this.stopPlayback();
      this.stopVideoPlayback();
      this.resetTrimRange();
      this.getActiveRecorder()?.stop();
      if(this.recordingType === 'voice') {
        opusDecodeController.setKeepAlive(false);
      }
    };
    this.onPauseToggleClick = () => {
      if(!this.active) {
        return;
      }
      if(this.recordingType === 'video') {
        this.onVideoPauseToggleClick();
        return;
      }
      if(!this.recorder) {
        return;
      }
      if(this.recordPaused) {
        this.stopPlayback();
        this.resetTrimRange();
        if(typeof this.recorder.resume === 'function') {
          this.recorder.resume();
        }
        this.recordPaused = false;
        this.recordStartTime = Date.now();
        this.voiceRecordingPanel?.setMode('recording');
        this.voiceRecordingPanel?.setSeekable(false);
        this.liveWaveformAnalyser?.setPaused(false);
        this.waveformAnalyser?.setPaused(false);
        this.startRecordingTimerLoop();
      } else {
        if(typeof this.recorder.pause !== 'function') {
          return;
        }
        this.recordAccumulatedMs += Date.now() - this.recordStartTime;
        this.recordPaused = true;
        this.liveWaveformAnalyser?.setPaused(true);
        this.waveformAnalyser?.setPaused(true);
        const fullPeaks = this.waveformAnalyser?.getCurrentPeaks();
        if(fullPeaks && fullPeaks.length) {
          this.voiceRecordingPanel?.setPeaks(fullPeaks);
        }
        this.voiceRecordingPanel?.setTrimMinSpanRatio(computeMinTrimSpanRatio(this.recordAccumulatedMs));
        this.voiceRecordingPanel?.setMode('paused');
        this.voiceRecordingPanel?.setPlaybackProgress(undefined);
        this.voiceRecordingPanel?.setSeekable(true);
        this.updateVoiceTrimTimer();
        Promise.resolve(this.recorder.pause()).catch(() => {});
      }
    };
    this.onPlayToggleClick = () => {
      if(!this.active || !this.recordPaused) {
        return;
      }
      if(this.recordingType === 'video') {
        this.onVideoPlayToggleClick();
        return;
      }
      if(this.playbackAudio && !this.playbackAudio.paused) {
        this.playbackAudio.pause();
        return;
      }
      if(this.playbackAudio && this.playbackAudio.duration && !isNaN(this.playbackAudio.duration)) {
        const bounds = getTrimBoundsSec(this.getTrimRange(), this.playbackAudio.duration);
        if(
          this.playbackAudio.currentTime < bounds.startSec ||
          this.playbackAudio.currentTime >= bounds.endSec - 0.03
        ) {
          this.playbackAudio.currentTime = bounds.startSec;
        }
        this.playbackAudio.play().catch(() => {});
        return;
      }
      this.startPlaybackFromSnapshot();
    };
    this.constructRecorder();
    this.voiceRecordingPanel = new VoiceRecordingPanel({
      onCancel: () => this.onCancelRecordClick(),
      onPauseToggle: () => this.onPauseToggleClick(),
      onPlayToggle: () => this.onPlayToggleClick(),
      onSeek: (progress) => this.onPlaybackSeek(progress),
      onTrimChange: (range) => this.onTrimRangeChange(range)
    });
    this.input.newMessageWrapper.insertBefore(this.voiceRecordingPanel.element, this.input.btnSendContainer);
    this.setupRecordingModeMenu();
  }

  ensureVideoRecordingPanel() {
    if(this.videoRecordingPanel || !this.videoRecorder) {
      return this.videoRecordingPanel;
    }
    this.videoRecordingPanel = createVideoRecordingPanel({
      onSeek: (progress) => this.onVideoPlaybackSeek(progress),
      onTrimChange: (range) => this.onTrimRangeChange(range)
    });
    getOverlayRoot().append(this.videoRecordingPanel.element);
    return this.videoRecordingPanel;
  }

  getPlaybackUrlScope() {
    if(!this.playbackUrlScope) {
      this.playbackUrlScope = new ObjectURLScope();
    }
    return this.playbackUrlScope;
  }

  getTrimRange() {
    return this.trimRange || {startRatio: 0, endRatio: 1, isTrimmed: false};
  }

  resetTrimRange() {
    this.trimRange = {startRatio: 0, endRatio: 1, isTrimmed: false};
    this.voiceRecordingPanel?.resetTrimRange({silent: true});
    this.videoRecordingPanel?.resetTrimRange({silent: true});
  }

  onTrimRangeChange(range) {
    if(!this.active || !this.recordPaused) {
      return;
    }
    const minSpanRatio = computeMinTrimSpanRatio(this.recordAccumulatedMs);
    const normalized = normalizeTrimRange(range?.startRatio, range?.endRatio, minSpanRatio);
    this.trimRange = normalized;
    this.voiceRecordingPanel?.setTrimRange(normalized.startRatio, normalized.endRatio, {silent: true});
    if(this.recordingType === 'video') {
      this.videoRecordingPanel?.setTrimRange(normalized.startRatio, normalized.endRatio, {silent: true});
      this.onVideoTrimRangeChanged(normalized, range?.activeEdge);
      return;
    }
    this.onVoiceTrimRangeChanged(normalized, range?.activeEdge);
  }

  constructRecorder() {
    const config = {
      encoderSampleRate: 48000,
      monitorGain: 0,
      numberOfChannels: 1,
      recordingGain: 1,
      reuseWorker: true
    };
    if(isNativeVoiceRecorderSupported()) {
      try {
        this.recorder = new NativeVoiceRecorder(config);
      } catch(err) {
        console.error('NativeVoiceRecorder constructor error:', err);
      }
    }
    if(!this.recorder) {
      const Recorder = window.Recorder;
      if(Recorder) {
        try {
          this.recorder = new Recorder(config);
        } catch(err) {
          console.error('Recorder constructor error:', err);
        }
      }
    }
    if(isNativeVideoRecorderSupported()) {
      try {
        this.videoRecorder = new NativeVideoRecorder({
          width: 400,
          height: 400,
          frameRate: 30,
          videoBitsPerSecond: 1200000,
          audioBitsPerSecond: 64000
        });
      } catch(err) {
        console.error('NativeVideoRecorder constructor error:', err);
      }
    }
    if(!this.recorder) {
      return;
    }
    attachClickEvent(this.input.btnCancelRecord, this.onCancelRecordClick, {listenerSetter: this.input.listenerSetter});
    this.recorder.onstop = () => {
      this.setRecording(false);
      this.input.chatInput.classList.remove('is-locked');
      if(this.waveformAnalyser) {
        this.waveformAnalyser.finish();
        this.waveformAnalyser = undefined;
      }
      this.teardownLiveWaveform();
      this.stopPlayback();
      this.resetTrimRange();
      this.setVoiceRecordingMenuGuard(false);
    };
    this.recorder.ondataavailable = async(typedArray) => {
      const capturedTrim = {...this.getTrimRange()};
      const totalDurationMs = this.getRecordingElapsedMs();
      cleanupRecordingGuards(this);
      const rawWaveform = this.waveformAnalyser?.finish();
      this.waveformAnalyser = undefined;
      if(this.recordCanceled) {
        return;
      }
      const prepared = await prepareRecordingSendingParams(this);
      if(!prepared) {
        return;
      }
      const {sendingParams, isEphemeral} = prepared;
      const totalDurationSec = totalDurationMs / 1000;
      const dataBlob = new Blob([typedArray], {type: 'audio/ogg'});
      let decoded;
      try {
        decoded = await opusDecodeController.decode(typedArray, false);
      } finally {
        opusDecodeController.setKeepAlive(false);
      }
      const sendAudio = await applyVoiceTrimBeforeSend({
        dataBlob,
        decodedBlob: decoded.blob,
        rawWaveform,
        trimRange: capturedTrim,
        totalDurationSec
      }).catch(reportTrimFailure);
      if(!sendAudio) return;
      backend.messages.sendMedia({
        ...sendingParams,
        files: [{file: sendAudio.file}],
        isVoiceMessage: true,
        isMedia: true,
        duration: sendAudio.duration,
        waveform: sendAudio.waveform,
        objectURLBlob: sendAudio.objectURLBlob,
        clearDraft: true
      });
      this.input.onMessageSent(false, true, isEphemeral);
    };
    if(this.videoRecorder) {
      this.videoRecorder.onstop = () => {
        this.setRecording(false);
        this.videoLimitReached = false;
        this.input.chatInput.classList.remove('is-locked');
        this.stopVideoPlayback();
        this.teardownVideoWaveform();
        this.resetTrimRange();
        this.voiceRecordingPanel?.setMode('recording');
        this.voiceRecordingPanel?.clearPeaks();
        this.videoRecordingPanel?.reset();
        setTimeout(() => this.videoRecorder?.releaseStream(), 300);
        this.setVoiceRecordingMenuGuard(false);
      };
      this.videoRecorder.ondataavailable = async(blob) => {
        const capturedTrim = {...this.getTrimRange()};
        const totalDurationMs = this.getRecordingElapsedMs();
        cleanupRecordingGuards(this);
        if(this.recordCanceled) {
          return;
        }
        const source = capturedTrim.isTrimmed ? this.videoRecorder.getSnapshot() ?? blob : blob;
        const poster = !capturedTrim.isTrimmed && this.captureVideoPoster();
        const prepared = await prepareRecordingSendingParams(this);
        if(!prepared) {
          return;
        }
        const {sendingParams, isEphemeral} = prepared;
        const recording = capturedTrim.isTrimmed ?
          await trimVideoRecording(source, capturedTrim).catch(reportTrimFailure) :
          {file: blob, duration: Math.floor(totalDurationMs / 1000), thumb: await poster};
        if(!recording) return;
        const {file, duration, thumb} = recording;
        backend.messages.sendMedia({
          ...sendingParams,
          files: [{file}],
          duration,
          isRoundMessage: true,
          isMedia: true,
          width: 400,
          height: 400,
          objectURLBlob: file,
          thumb,
          clearDraft: true
        });
        this.input.onMessageSent(false, true, isEphemeral);
      };
    }
  }

  getRecordingElapsedMs() {
    if(this.recordPaused) {
      return this.recordAccumulatedMs;
    }
    return this.recordAccumulatedMs + (Date.now() - this.recordStartTime);
  }

  teardownLiveWaveform() {
    if(this.liveWaveformAnalyser) {
      this.liveWaveformAnalyser.destroy();
      this.liveWaveformAnalyser = undefined;
    }
  }

  setVoiceRecordingMenuGuard(active) {
    if(this.voiceMenuClickGuard) {
      getAppWindow().document.removeEventListener('click', this.voiceMenuClickGuard, {capture: true});
      this.voiceMenuClickGuard = undefined;
    }
    if(!active || !this.active) {
      return;
    }
    this.voiceMenuClickGuard = (e) => {
      if(findUpClassName(e.target, 'btn-menu')) {
        return;
      }
      cancelEvent(e);
      if(contextMenuController.isOpened()) {
        contextMenuController.close();
      }
    };
    getAppWindow().document.addEventListener('click', this.voiceMenuClickGuard, {capture: true});
  }

  finishRecordingFromMenu() {
    if(!this.active) {
      return;
    }
    this.stopPlayback();
    this.stopVideoPlayback();
    this.getActiveRecorder()?.stop();
  }

  setRecording(value) {
    if(this.active === value) {
      return;
    }
    this.active = value;
    this.input.inputState.set({isRecording: value});
    this.input.setShrinking(this.active, ['is-recording']);
    this.input.updateSendBtn();
    this.input.onRecording?.(value);
  }

  consumeLongPressSuppression() {
    if(this.recordModeLongPressed) {
      this.recordModeLongPressed = false;
      this.clearRecordPressGesture = () => {};
      this.recordPressTimer = 0;
      return true;
    }
    return false;
  }

  hasAnyRecorder() {
    return !!(this.recorder || this.videoRecorder);
  }

  hasVoiceRecorder() {
    return !!this.recorder;
  }

  handleSendButtonClick() {
    if(this.getRecordingElapsedMs() < RECORD_MIN_TIME) {
      this.onCancelRecordClick();
    } else {
      this.stopPlayback();
      this.stopVideoPlayback();
      this.getActiveRecorder()?.stop();
    }
  }

  startActive() {
    this.startRecordingNow(this.getActiveRecordingMediaType());
  }

  canSwitchRecordingMode() {
    return this.input.isInputEmpty() &&
      !this.active &&
      !this.input.forwarding &&
      !this.input.editMsgId &&
      !this.input.suggestedPost?.hasMedia &&
      this.input.chat.type !== ChatType.Stories &&
      !!this.recorder &&
      !!this.videoRecorder;
  }

  toggleOrStartRecording() {
    if(!this.canSwitchRecordingMode()) {
      this.startActive();
      return;
    }
    this.clearRecordPressGesture();
    const win = getAppWindow();
    let startedRecording = false;
    const cleanup = () => {
      if(this.recordPressTimer) {
        win.clearTimeout(this.recordPressTimer);
        this.recordPressTimer = 0;
      }
      win.removeEventListener('mouseup', onRelease, true);
      win.removeEventListener('touchend', onRelease, true);
      win.removeEventListener('touchcancel', onCancel, true);
      win.removeEventListener('blur', onCancel);
      this.clearRecordPressGesture = () => {};
    };
    const onCancel = () => {
      cleanup();
    };
    const onRelease = () => {
      cleanup();
      if(startedRecording || !this.canSwitchRecordingMode()) {
        return;
      }
      const nextType = this.getActiveRecordingMediaType() === 'video' ? 'voice' : 'video';
      this.setRecordingMediaType(nextType);
      toastNew({
        langPackKey: nextType === 'video' ? 'Chat.Input.Record.VideoTip' : 'Chat.Input.Record.VoiceTip'
      });
    };
    this.clearRecordPressGesture = cleanup;
    win.addEventListener('mouseup', onRelease, true);
    win.addEventListener('touchend', onRelease, true);
    win.addEventListener('touchcancel', onCancel, true);
    win.addEventListener('blur', onCancel);
    this.recordPressTimer = win.setTimeout(() => {
      this.recordPressTimer = 0;
      startedRecording = true;
      cleanup();
      if(this.canSwitchRecordingMode()) {
        this.startActive();
      }
    }, 180);
  }

  setRecordingMediaType(type) {
    this.input.chat.setAppSettings('recordingMediaType', type);
    this.input.updateSendBtn();
  }

  setupRecordingModeMenu() {
    this.clearRecordPressGesture = () => {};
    this.recordPressTimer = 0;
    if(!this.recorder || !this.videoRecorder) {
      return;
    }
    createContextMenu({
      buttons: [{
        icon: 'microphone',
        text: 'Chat.Input.Record.Voice',
        onClick: () => this.setRecordingMediaType('voice'),
        verify: () => this.canSwitchRecordingMode() && this.getActiveRecordingMediaType() !== 'voice'
      }, {
        icon: 'recordround',
        text: 'Chat.Input.Record.Video',
        onClick: () => this.setRecordingMediaType('video'),
        verify: () => this.canSwitchRecordingMode() && this.getActiveRecordingMediaType() !== 'video'
      }],
      listenTo: this.input.btnSend,
      listenerSetter: this.input.listenerSetter
    });
  }

  getActiveRecordingMediaType() {
    if(this.active) {
      return this.recordingType;
    }
    const persisted = this.input.chat?.appSettings?.recordingMediaType ?? 'voice';
    if(persisted === 'video' && !this.videoRecorder) {
      return 'voice';
    }
    if(persisted === 'voice' && !this.recorder) {
      return 'video';
    }
    return persisted;
  }

  getActiveRecorder() {
    if(!this.active) {
      return undefined;
    }
    return this.recordingType === 'video' ? this.videoRecorder : this.recorder;
  }

  startRecordingNow(type) {
    if(this.active || this.isStartingRecording) {
      return;
    }
    if(type === 'video' && !this.videoRecorder) {
      return;
    }
    if(!this.input.verifyEphemeralCommand()) {
      return;
    }
    const sendingParams = this.input.chat.getMessageSendingParams();
    this.pinnedEphemeralSendingParams = sendingParams.ephemeral ? {
      ephemeral: true,
      ephemeralReceiverId: sendingParams.ephemeralReceiverId,
      peerId: sendingParams.peerId,
      threadId: sendingParams.threadId,
      replyToMsgId: sendingParams.replyToMsgId,
      replyTo: sendingParams.replyTo
    } : undefined;
    this.isStartingRecording = true;
    const promise = type === 'video' ? this.startVideoRecording() : this.startVoiceRecording();
    Promise.resolve(promise).catch(() => {}).finally(() => {
      this.isStartingRecording = false;
    });
  }

  destroy() {
    this.teardownVideoWaveform();
    this.stopPlayback();
    this.stopVideoPlayback();
    this.playbackUrlScope?.dispose();
    this.playbackUrlScope = undefined;
    this.videoRecorder?.releaseStream();
    if(this.recordingNavigationItem) {
      appNavigationController.removeItem(this.recordingNavigationItem);
      this.recordingNavigationItem = undefined;
    }
    this.voiceRecordingPanel?.destroy();
    this.voiceRecordingPanel = undefined;
    this.videoRecordingPanel?.destroy();
    this.videoRecordingPanel = undefined;
  }
}

Object.assign(ChatRecording.prototype, voiceRecordingMethods, videoRecordingMethods);
