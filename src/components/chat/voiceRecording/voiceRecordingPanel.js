// Self-contained recording UI overlay shown in the chat input while the user
// is recording (or has paused) a voice message. The whole subtree lives inside
// one absolutely-positioned container so the chat input can fade or slide it
// in/out atomically.
//
// Layout while recording:
//   [trash] [● red dot] [waveform .....................] [timer] [pause]
// Layout while paused / playing back:
//   [trash] [play/pause] [waveform .....................] [timer] [microphone]
//
// External wiring:
//   * pushPeak()           — call for every live amplitude during recording.
//   * setPeaks()           — replace buffer with the full recording (used for
//                            the static playback view once paused).
//   * setTimer()           — update the timer text (MM:SS,CS).
//   * setMode()            — switch between recording / paused (+ playing).
//   * setPlaybackProgress  — drives the playhead overlay during playback.
//   * onCancel             — discard recording.
//   * onPauseToggle        — pause while recording / resume recording while paused.
//   * onPlayToggle         — playback / pause playback (paused mode only).
import Icon from '@components/icon';
import Button from '@components/button';
import { attachClickEvent } from '@helpers/dom/clickEvent';
import ListenerSetter from '@helpers/listenerSetter';
import LiveWaveform from './liveWaveform';
export default class VoiceRecordingPanel {
    constructor(opts) {
        this.listenerSetter = new ListenerSetter();
        this.mode = 'recording';
        this.isPlaying = false;
        this.element = document.createElement('div');
        this.element.classList.add('voice-recording-panel');
        this.btnCancel = Button('btn-icon voice-recording-cancel danger');
        this.btnCancel.append(Icon('delete', 'voice-recording-cancel-icon'));
        this.leadEl = document.createElement('div');
        this.leadEl.classList.add('voice-recording-lead');
        this.dotEl = document.createElement('div');
        this.dotEl.classList.add('voice-recording-dot');
        this.btnPlayToggle = Button('btn-icon voice-recording-play');
        this.playPlayIcon = Icon('play', 'voice-recording-play-icon', 'voice-recording-play-icon--play');
        this.playPauseIcon = Icon('pause', 'voice-recording-play-icon', 'voice-recording-play-icon--pause');
        this.btnPlayToggle.append(this.playPlayIcon, this.playPauseIcon);
        this.leadEl.append(this.dotEl, this.btnPlayToggle);
        this.waveform = new LiveWaveform();
        this.timerEl = document.createElement('span');
        this.timerEl.classList.add('voice-recording-timer');
        this.timerEl.textContent = '0:00,0';
        this.btnPauseToggle = Button('btn-icon voice-recording-pause-toggle');
        this.pauseIconRecord = Icon('pause', 'voice-recording-pause-icon', 'voice-recording-pause-icon--pause');
        this.pauseIconMic = Icon('microphone', 'voice-recording-pause-icon', 'voice-recording-pause-icon--mic');
        this.btnPauseToggle.append(this.pauseIconRecord, this.pauseIconMic);
        this.pillEl = document.createElement('div');
        this.pillEl.classList.add('voice-recording-pill');
        this.pillEl.append(this.leadEl, this.waveform.element, this.timerEl);
        this.element.append(this.btnCancel, this.pillEl, this.btnPauseToggle);
        attachClickEvent(this.btnCancel, (e) => {
            var _a, _b;
            (_a = e === null || e === void 0 ? void 0 : e.preventDefault) === null || _a === void 0 ? void 0 : _a.call(e);
            (_b = e === null || e === void 0 ? void 0 : e.stopPropagation) === null || _b === void 0 ? void 0 : _b.call(e);
            opts.onCancel();
        }, { listenerSetter: this.listenerSetter });
        attachClickEvent(this.btnPauseToggle, (e) => {
            var _a, _b;
            (_a = e === null || e === void 0 ? void 0 : e.preventDefault) === null || _a === void 0 ? void 0 : _a.call(e);
            (_b = e === null || e === void 0 ? void 0 : e.stopPropagation) === null || _b === void 0 ? void 0 : _b.call(e);
            opts.onPauseToggle();
        }, { listenerSetter: this.listenerSetter });
        attachClickEvent(this.btnPlayToggle, (e) => {
            var _a, _b;
            (_a = e === null || e === void 0 ? void 0 : e.preventDefault) === null || _a === void 0 ? void 0 : _a.call(e);
            (_b = e === null || e === void 0 ? void 0 : e.stopPropagation) === null || _b === void 0 ? void 0 : _b.call(e);
            opts.onPlayToggle();
        }, { listenerSetter: this.listenerSetter });
        this.waveform.onSeek = (progress) => opts.onSeek(progress);
        this.setMode('recording');
    }
    setMode(mode) {
        this.mode = mode;
        this.element.classList.toggle('voice-recording-panel--paused', mode === 'paused');
        this.element.classList.toggle('voice-recording-panel--recording', mode === 'recording');
        if (mode === 'recording') {
            this.setPlaying(false);
            this.waveform.setProgress(undefined);
        }
    }
    getMode() {
        return this.mode;
    }
    setPlaying(isPlaying) {
        this.isPlaying = isPlaying;
        this.element.classList.toggle('voice-recording-panel--playing', isPlaying);
    }
    setSeekable(seekable) {
        this.waveform.setSeekable(seekable);
    }
    getIsPlaying() {
        return this.isPlaying;
    }
    setPlaybackProgress(progress) {
        this.waveform.setProgress(progress);
    }
    setTimer(text) {
        if (this.timerEl.textContent !== text)
            this.timerEl.textContent = text;
    }
    pushPeak(value) {
        this.waveform.pushPeak(value);
    }
    setPeaks(peaks) {
        this.waveform.setPeaks(peaks);
    }
    clearPeaks() {
        this.waveform.clear();
    }
    destroy() {
        this.listenerSetter.removeAll();
        this.waveform.destroy();
        this.element.remove();
    }
}
