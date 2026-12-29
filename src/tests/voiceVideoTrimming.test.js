import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

const decodeMock = vi.hoisted(() => vi.fn());

vi.mock('@lib/apiManagerProxy', () => ({
  default: {
    addSharedObjectURLUpdateListener: vi.fn(),
    invoke: vi.fn(),
    invokeVoid: vi.fn()
  }
}));
vi.mock('@lib/opusDecodeController', () => ({
  default: {
    decode: decodeMock,
    setKeepAlive: vi.fn()
  }
}));
vi.mock('@stores/appSettings', () => ({
  appSettings: {callDevices: {}}
}));
vi.mock('@components/toast', () => ({
  toast: vi.fn(),
  toastNew: vi.fn()
}));
vi.mock('@components/appMediaPlaybackController', () => ({
  default: {setSingleMedia: vi.fn(() => vi.fn())}
}));
vi.mock('@components/wrappers/peerTitle', () => ({
  default: vi.fn(async() => document.createElement('span'))
}));
vi.mock('@helpers/createPoster', () => ({
  createPosterFromMedia: vi.fn(async() => undefined)
}));
vi.mock('@components/chat/recording/parts/shared', async() => {
  const trimUtils = await vi.importActual('@components/chat/recording/parts/trimUtils');
  return {
    ...trimUtils,
    RECORD_MIN_TIME: 500,
    VIDEO_RECORD_MAX_MS: 60000,
    CLASS_NAME: 'chat-input',
    attachRecordingDismissGuards: vi.fn(),
    checkCanStartRecording: vi.fn(async() => true),
    handleRecorderStartError: vi.fn()
  };
});

import {
  computeTrimmedWaveform,
  decodeWavArrayBuffer,
  encodePcmToWavBlob,
  normalizeTrimRange,
  packWaveform5Bit,
  trimAudioRange,
  unpackWaveform5Bit
} from '@helpers/audio/trimAudioBlob';
import VoiceRecordingPanel from '@components/chat/voiceRecording/voiceRecordingPanel';
import {
  createVideoRecordingPanel,
  createVideoRecordingPanelModel
} from '@components/chat/recording/videoRecordingPanel';
import {
  applyVideoTrimMetadata,
  applyVoiceTrimBeforeSend,
  buildTrimMetadata,
  computeMinTrimSpanRatio,
  formatTrimmedDuration,
  getTrimBoundsSec
} from '@components/chat/recording/parts/trimUtils';
import {voiceRecordingMethods} from '@components/chat/recording/parts/voice';
import {videoRecordingMethods} from '@components/chat/recording/parts/video';
import {ObjectURLScope} from '@helpers/objectUrl';

function makeSineWavBlob({sampleRate = 16000, durationSec = 4, freqHz = 440, amplitude = 0.5} = {}) {
  const frames = Math.round(sampleRate * durationSec);
  const pcm = new Float32Array(frames);
  for(let i = 0; i < frames; ++i) {
    pcm[i] = Math.sin((2 * Math.PI * freqHz * i) / sampleRate) * amplitude;
  }
  return encodePcmToWavBlob([pcm], sampleRate);
}

function makeSegmentedWavBlob({sampleRate = 8000, segments} = {}) {
  const totalFrames = segments.reduce((sum, s) => sum + Math.round(s.sec * sampleRate), 0);
  const pcm = new Float32Array(totalFrames);
  let cursor = 0;
  for(const seg of segments) {
    const count = Math.round(seg.sec * sampleRate);
    pcm.fill(seg.value, cursor, cursor + count);
    cursor += count;
  }
  return encodePcmToWavBlob([pcm], sampleRate);
}

describe('trimAudioBlob utilities', () => {
  const originalAudioContext = globalThis.AudioContext;
  const originalOfflineAudioContext = globalThis.OfflineAudioContext;
  const originalAudioEncoder = globalThis.AudioEncoder;
  const originalAudioData = globalThis.AudioData;

  afterEach(() => {
    globalThis.AudioContext = originalAudioContext;
    globalThis.OfflineAudioContext = originalOfflineAudioContext;
    globalThis.AudioEncoder = originalAudioEncoder;
    globalThis.AudioData = originalAudioData;
    vi.restoreAllMocks();
  });

  it('normalizes trim ranges safely with clamping and minimum span', () => {
    expect(normalizeTrimRange(-0.5, 1.8, 0.05)).toEqual({
      startRatio: 0,
      endRatio: 1,
      isTrimmed: false
    });

    const swapped = normalizeTrimRange(0.75, 0.25, 0.05);
    expect(swapped.startRatio).toBeCloseTo(0.25, 6);
    expect(swapped.endRatio).toBeCloseTo(0.75, 6);
    expect(swapped.isTrimmed).toBe(true);

    const collapsedNearStart = normalizeTrimRange(0.2, 0.21, 0.1);
    expect(collapsedNearStart.startRatio).toBeCloseTo(0.2, 6);
    expect(collapsedNearStart.endRatio).toBeCloseTo(0.3, 6);
    expect(collapsedNearStart.endRatio - collapsedNearStart.startRatio).toBeGreaterThanOrEqual(0.1 - 1e-6);

    const collapsedNearEnd = normalizeTrimRange(0.98, 0.99, 0.1);
    expect(collapsedNearEnd.endRatio).toBeCloseTo(1, 6);
    expect(collapsedNearEnd.startRatio).toBeCloseTo(0.9, 6);

    const nanFallback = normalizeTrimRange(Number.NaN, undefined, 0.05);
    expect(nanFallback).toEqual({startRatio: 0, endRatio: 1, isTrimmed: false});
  });

  it('slices and resamples packed 5-bit Telegram waveforms and peak arrays', () => {
    const samples = new Uint8Array(100);
    for(let i = 0; i < 50; ++i) {
      samples[i] = 4;
    }
    for(let i = 50; i < 100; ++i) {
      samples[i] = 28;
    }
    const packed = packWaveform5Bit(samples);
    expect(packed.length).toBe(63);
    expect(Array.from(unpackWaveform5Bit(packed))).toEqual(Array.from(samples));

    const untrimmed = computeTrimmedWaveform(packed, 0, 1);
    expect(Array.from(untrimmed)).toEqual(Array.from(packed));

    const secondHalfPacked = computeTrimmedWaveform(packed, 0.5, 1);
    const secondHalf = unpackWaveform5Bit(secondHalfPacked);
    expect(secondHalf.length).toBe(100);
    expect(secondHalf.every((v) => v === 28)).toBe(true);

    const firstHalfPacked = computeTrimmedWaveform(packed, 0, 0.5);
    const firstHalf = unpackWaveform5Bit(firstHalfPacked);
    expect(firstHalf.every((v) => v === 4)).toBe(true);

    const peaks = [0.1, 0.1, 0.9, 0.9];
    const trimmedPeaks = computeTrimmedWaveform(peaks, 0.5, 1);
    expect(trimmedPeaks.length).toBe(4);
    expect(trimmedPeaks.every((v) => Math.abs(v - 0.9) < 1e-6)).toBe(true);
  });

  it('returns the original blob unchanged when trim range covers full duration', async() => {
    const blob = makeSineWavBlob({durationSec: 4});
    const result = await trimAudioRange({blob, startSec: 0, endSec: 4, totalDuration: 4});
    expect(result.trimmed).toBe(false);
    expect(result.blob).toBe(blob);
    expect(result.duration).toBe(4);
  });

  it('trims audio via AudioContext.decodeAudioData and falls back to WAV encoding', async() => {
    const sampleRate = 8000;
    const pcm = new Float32Array(sampleRate * 4);
    pcm.fill(0.1, 0, sampleRate);
    pcm.fill(0.5, sampleRate, sampleRate * 3);
    pcm.fill(-0.25, sampleRate * 3, sampleRate * 4);

    const decodeAudioData = vi.fn(async() => ({
      numberOfChannels: 1,
      sampleRate,
      length: pcm.length,
      duration: 4,
      getChannelData: () => pcm
    }));
    const close = vi.fn(async() => {});
    globalThis.AudioContext = class MockAudioContext {
      constructor() {
        this.state = 'running';
        this.decodeAudioData = decodeAudioData;
        this.close = close;
      }
    };
    globalThis.AudioEncoder = undefined;
    globalThis.AudioData = undefined;

    const sourceBlob = new Blob([new Uint8Array([1, 2, 3, 4])], {type: 'audio/ogg'});
    const result = await trimAudioRange({
      blob: sourceBlob,
      startSec: 1,
      endSec: 3,
      totalDuration: 4
    });

    expect(decodeAudioData).toHaveBeenCalledOnce();
    expect(close).toHaveBeenCalledOnce();
    expect(result.trimmed).toBe(true);
    expect(result.mimeType).toBe('audio/wav');
    expect(result.duration).toBeCloseTo(2, 3);
    expect(result.startSec).toBeCloseTo(1, 3);
    expect(result.endSec).toBeCloseTo(3, 3);

    const decodedOut = decodeWavArrayBuffer(await result.blob.arrayBuffer());
    expect(decodedOut.duration).toBeCloseTo(2, 3);
    expect(decodedOut.channels[0][0]).toBeCloseTo(0.5, 2);
    expect(decodedOut.channels[0][decodedOut.length - 1]).toBeCloseTo(0.5, 2);
  });

  it('trims WAV blobs directly in headless environments without AudioContext', async() => {
    globalThis.AudioContext = undefined;
    globalThis.OfflineAudioContext = undefined;
    globalThis.AudioEncoder = undefined;
    globalThis.AudioData = undefined;

    const wavBlob = makeSegmentedWavBlob({
      sampleRate: 8000,
      segments: [
        {sec: 2, value: 0.1},
        {sec: 4, value: 0.6},
        {sec: 2, value: -0.2}
      ]
    });

    const result = await trimAudioRange({
      blob: wavBlob,
      startSec: 2,
      endSec: 6,
      totalDuration: 8
    });

    expect(result.trimmed).toBe(true);
    expect(result.duration).toBeCloseTo(4, 3);
    expect(result.blob.type).toBe('audio/wav');
    const decoded = decodeWavArrayBuffer(await result.blob.arrayBuffer());
    expect(decoded.duration).toBeCloseTo(4, 3);
    expect(decoded.channels[0][100]).toBeCloseTo(0.6, 2);
  });

  it('re-encodes trimmed audio to OGG/Opus when WebCodecs AudioEncoder is available', async() => {
    globalThis.AudioContext = undefined;
    globalThis.OfflineAudioContext = undefined;

    const encodedChunks = [];
    globalThis.AudioData = class MockAudioData {
      constructor(init) {
        this.init = init;
        this.closed = false;
      }
      close() {
        this.closed = true;
      }
    };
    globalThis.AudioEncoder = class MockAudioEncoder {
      static async isConfigSupported() {
        return {supported: true};
      }
      constructor({output}) {
        this.output = output;
        this.state = 'unconfigured';
      }
      configure(cfg) {
        this.config = cfg;
        this.state = 'configured';
      }
      encode(audioData) {
        encodedChunks.push(audioData.init.numberOfFrames);
        const fakePacket = new Uint8Array([0xFC, 0x01, 0x02, 0x03]);
        this.output({
          byteLength: fakePacket.length,
          duration: 20000,
          copyTo: (dest) => dest.set(fakePacket)
        }, {});
      }
      async flush() {}
      close() {
        this.state = 'closed';
      }
    };

    const wavBlob = makeSineWavBlob({sampleRate: 48000, durationSec: 2});
    const result = await trimAudioRange({
      blob: wavBlob,
      startSec: 0.5,
      endSec: 1.5,
      totalDuration: 2
    });

    expect(result.trimmed).toBe(true);
    expect(result.blob.type).toBe('audio/ogg');
    expect(result.wavBlob.type).toBe('audio/wav');
    expect(result.duration).toBeCloseTo(1, 2);
    expect(encodedChunks.length).toBeGreaterThan(0);

    const bytes = new Uint8Array(await result.blob.arrayBuffer());
    expect(String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3])).toBe('OggS');
  });
});

describe('VoiceRecordingPanel trim handles and voice playback/send flow', () => {
  let panel;
  let originalCreateObjectURL;
  let originalRevokeObjectURL;

  beforeEach(() => {
    originalCreateObjectURL = URL.createObjectURL;
    originalRevokeObjectURL = URL.revokeObjectURL;
    let urlIdx = 0;
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: vi.fn(() => `blob:test/voice-${++urlIdx}`)
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      value: vi.fn()
    });
  });

  afterEach(() => {
    panel?.destroy();
    panel = undefined;
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: originalCreateObjectURL
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      value: originalRevokeObjectURL
    });
    vi.restoreAllMocks();
  });

  it('shows draggable trim handles only when paused and enforces min span', () => {
    const onTrimChange = vi.fn();
    panel = new VoiceRecordingPanel({
      onCancel: vi.fn(),
      onPauseToggle: vi.fn(),
      onPlayToggle: vi.fn(),
      onSeek: vi.fn(),
      onTrimChange
    });
    document.body.append(panel.element);

    const trimEl = panel.element.querySelector('.voice-recording-trim');
    const startHandle = panel.element.querySelector('[data-trim-edge="start"]');
    const endHandle = panel.element.querySelector('[data-trim-edge="end"]');
    expect(trimEl.classList.contains('voice-recording-trim--enabled')).toBe(false);

    panel.timelineEl.getBoundingClientRect = () => ({
      left: 100,
      width: 200,
      top: 0,
      height: 28,
      right: 300,
      bottom: 28
    });

    panel.setTrimMinSpanRatio(0.1);
    panel.setMode('paused');
    expect(trimEl.classList.contains('voice-recording-trim--enabled')).toBe(true);

    // Drag start handle to 25% (clientX = 150)
    startHandle.dispatchEvent(new MouseEvent('mousedown', {bubbles: true, clientX: 100, button: 0}));
    window.dispatchEvent(new MouseEvent('mousemove', {bubbles: true, clientX: 150}));
    window.dispatchEvent(new MouseEvent('mouseup', {bubbles: true, clientX: 150}));

    // Drag end handle to 58.333% (clientX = 216.666) -> span = 1/3 (4s of 12s)
    endHandle.dispatchEvent(new MouseEvent('mousedown', {bubbles: true, clientX: 300, button: 0}));
    window.dispatchEvent(new MouseEvent('mousemove', {bubbles: true, clientX: 216.666}));
    window.dispatchEvent(new MouseEvent('mouseup', {bubbles: true, clientX: 216.666}));

    const range = panel.getTrimRange();
    expect(range.startRatio).toBeCloseTo(0.25, 2);
    expect(range.endRatio).toBeCloseTo(0.583, 2);
    expect(range.isTrimmed).toBe(true);
    expect(panel.element.classList.contains('voice-recording-panel--trimmed')).toBe(true);
    expect(onTrimChange).toHaveBeenCalled();

    // Dragging start past end - minSpan clamps cleanly
    startHandle.dispatchEvent(new MouseEvent('mousedown', {bubbles: true, clientX: 150, button: 0}));
    window.dispatchEvent(new MouseEvent('mousemove', {bubbles: true, clientX: 290}));
    window.dispatchEvent(new MouseEvent('mouseup', {bubbles: true, clientX: 290}));

    const clamped = panel.getTrimRange();
    expect(clamped.endRatio - clamped.startRatio).toBeCloseTo(0.1, 2);

    // Resuming recording resets trim range and disables handles
    panel.setMode('recording');
    expect(trimEl.classList.contains('voice-recording-trim--enabled')).toBe(false);
    expect(panel.getTrimRange()).toEqual({startRatio: 0, endRatio: 1, isTrimmed: false});
  });

  it('displays live trimmed duration and constrains voice preview playback strictly to [startSec, endSec]', async() => {
    const setTimer = vi.fn();
    const setPlaying = vi.fn();
    const setPlaybackProgress = vi.fn();

    const listeners = new Map();
    const mockAudio = {
      preload: '',
      src: '',
      duration: 12,
      currentTime: 0,
      paused: true,
      addEventListener: (ev, fn) => {
        if(!listeners.has(ev)) {
          listeners.set(ev, []);
        }
        listeners.get(ev).push(fn);
      },
      removeEventListener: (ev, fn) => {
        const list = listeners.get(ev);
        if(list) {
          const idx = list.indexOf(fn);
          if(idx >= 0) {
            list.splice(idx, 1);
          }
        }
      },
      dispatch(ev) {
        (listeners.get(ev) || []).slice().forEach((fn) => fn());
      },
      play: vi.fn(function() {
        this.paused = false;
        this.dispatch('play');
        return Promise.resolve();
      }),
      pause: vi.fn(function() {
        this.paused = true;
        this.dispatch('pause');
      })
    };

    const OriginalAudio = globalThis.Audio;
    globalThis.Audio = vi.fn(function(url) {
      mockAudio.src = url;
      return mockAudio;
    });

    decodeMock.mockResolvedValue({
      blob: new Blob([new Uint8Array([1, 2, 3])], {type: 'audio/wav'})
    });

    try {
      const scope = new ObjectURLScope();
      const ctx = {
        ...voiceRecordingMethods,
        active: true,
        recordingType: 'voice',
        recordPaused: true,
        recordAccumulatedMs: 12000,
        trimRange: {startRatio: 0.25, endRatio: 7 / 12, isTrimmed: true},
        getTrimRange() {
          return this.trimRange;
        },
        getPlaybackUrlScope() {
          return scope;
        },
        recorder: {
          getSnapshot: () => new Uint8Array([1, 2, 3, 4])
        },
        voiceRecordingPanel: {
          setTimer,
          setPlaying,
          setPlaybackProgress
        }
      };

      // Live trimmed duration: 12s * (7/12 - 3/12) = 4s -> '0:04' instead of '0:12'
      ctx.updateVoiceTrimTimer();
      expect(setTimer).toHaveBeenLastCalledWith('0:04');

      await ctx.startPlaybackFromSnapshot();
      expect(mockAudio.currentTime).toBeCloseTo(3, 2);
      expect(URL.createObjectURL).toHaveBeenCalledOnce();

      // Advance time past endSec (7s) -> must stop and reset to startSec (3s)
      mockAudio.currentTime = 7.1;
      mockAudio.dispatch('timeupdate');
      expect(mockAudio.pause).toHaveBeenCalled();
      expect(mockAudio.currentTime).toBeCloseTo(3, 2);
      expect(setTimer).toHaveBeenLastCalledWith('0:04');

      // Seeking inside trim range moves directly to the requested timestamp
      ctx.onPlaybackSeek(0.5);
      expect(mockAudio.currentTime).toBeCloseTo(6, 2);

      // Seeking before startRatio clamps to startSec (3s)
      ctx.onPlaybackSeek(0.05);
      expect(mockAudio.currentTime).toBeCloseTo(3, 2);

      // Seeking past endRatio clamps to endRatio (7/12)
      ctx.onPlaybackSeek(0.95);
      expect(setPlaybackProgress).toHaveBeenLastCalledWith(7 / 12);

      ctx.stopPlayback();
      expect(URL.revokeObjectURL).toHaveBeenCalledOnce();
    } finally {
      globalThis.Audio = OriginalAudio;
    }
  });

  it('applies trimAudioRange and computeTrimmedWaveform right before sending a trimmed voice note', async() => {
    const wavBlob = makeSegmentedWavBlob({
      sampleRate: 8000,
      segments: [
        {sec: 3, value: 0.1},
        {sec: 4, value: 0.7},
        {sec: 5, value: 0.1}
      ]
    });
    const rawSamples = new Uint8Array(100);
    rawSamples.fill(3, 0, 25);
    rawSamples.fill(29, 25, 59);
    rawSamples.fill(3, 59, 100);
    const rawWaveform = packWaveform5Bit(rawSamples);
    const oggBlob = new Blob([new Uint8Array([1, 2, 3])], {type: 'audio/ogg'});

    const untrimmed = await applyVoiceTrimBeforeSend({
      dataBlob: oggBlob,
      decodedBlob: wavBlob,
      rawWaveform,
      trimRange: {startRatio: 0, endRatio: 1, isTrimmed: false},
      totalDurationSec: 12
    });
    expect(untrimmed.trimmed).toBe(false);
    expect(untrimmed.file).toBe(oggBlob);
    expect(untrimmed.duration).toBe(12);
    expect(untrimmed.waveform).toBe(rawWaveform);

    const trimmed = await applyVoiceTrimBeforeSend({
      dataBlob: oggBlob,
      decodedBlob: wavBlob,
      rawWaveform,
      trimRange: {startRatio: 0.25, endRatio: 7 / 12, isTrimmed: true},
      totalDurationSec: 12
    });
    expect(trimmed.trimmed).toBe(true);
    expect(trimmed.duration).toBe(4);
    expect(trimmed.waveform.length).toBe(63);
    const unpackedTrimmed = unpackWaveform5Bit(trimmed.waveform);
    expect(unpackedTrimmed.every((v) => v === 29)).toBe(true);
    const decodedTrimmed = decodeWavArrayBuffer(await trimmed.objectURLBlob.arrayBuffer());
    expect(decodedTrimmed.duration).toBeCloseTo(4, 2);
  });
});

describe('Round-video trim range, preview loop constraint, and send metadata', () => {
  let panel;
  let originalCreateObjectURL;
  let originalRevokeObjectURL;

  beforeEach(() => {
    originalCreateObjectURL = URL.createObjectURL;
    originalRevokeObjectURL = URL.revokeObjectURL;
    let urlIdx = 0;
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: vi.fn(() => `blob:test/video-${++urlIdx}`)
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      value: vi.fn()
    });
  });

  afterEach(() => {
    panel?.destroy();
    panel = undefined;
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: originalCreateObjectURL
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      value: originalRevokeObjectURL
    });
    vi.restoreAllMocks();
  });

  it('tracks trim state in VideoRecordingPanel model and renders scrubber when paused', () => {
    const model = createVideoRecordingPanelModel();
    expect(model.getTrimRange()).toEqual({startRatio: 0, endRatio: 1, isTrimmed: false});
    model.setDuration(12);
    model.setTrimRange(0.25, 0.75);
    expect(model.getTrimRange()).toEqual({startRatio: 0.25, endRatio: 0.75, isTrimmed: true});
    model.reset();
    expect(model.getTrimRange()).toEqual({startRatio: 0, endRatio: 1, isTrimmed: false});
    expect(model.getDuration()).toBe(0);

    const onTrimChange = vi.fn();
    const onSeek = vi.fn();
    panel = createVideoRecordingPanel({onTrimChange, onSeek});
    document.body.append(panel.element);

    expect(panel.trimBarEl.classList.contains('video-recording-trim-bar--visible')).toBe(false);
    panel.setDuration(12);
    panel.setMode('paused');
    expect(panel.trimBarEl.classList.contains('video-recording-trim-bar--visible')).toBe(true);
    expect(panel.trimDurationEl.textContent).toBe('0:12');

    panel.setTrimRange(0.25, 7 / 12);
    expect(panel.trimDurationEl.textContent).toBe('0:04');
    expect(onTrimChange).toHaveBeenCalled();

    panel.trimTrackEl.getBoundingClientRect = () => ({
      left: 0,
      width: 200,
      top: 0,
      height: 20,
      right: 200,
      bottom: 20
    });
    panel.trimTrackEl.dispatchEvent(new MouseEvent('click', {bubbles: true, clientX: 190}));
    expect(onSeek).toHaveBeenCalledWith(expect.closeTo(7 / 12, 3));
  });

  it('constrains round-video loop preview to [startSec, endSec] and releases blob URLs via ObjectURLScope', () => {
    panel = createVideoRecordingPanel();
    panel.previewVideo.play = vi.fn(() => Promise.resolve());
    panel.previewVideo.pause = vi.fn();
    panel.previewVideo.load = vi.fn();
    Object.defineProperty(panel.previewVideo, 'duration', {
      configurable: true,
      value: 10
    });

    const scope = new ObjectURLScope();
    const voicePanel = {
      setPlaying: vi.fn(),
      setPlaybackProgress: vi.fn(),
      setTimer: vi.fn()
    };

    const ctx = {
      ...voiceRecordingMethods,
      ...videoRecordingMethods,
      active: true,
      recordingType: 'video',
      recordPaused: true,
      recordAccumulatedMs: 10000,
      trimRange: {startRatio: 0.2, endRatio: 0.6, isTrimmed: true},
      getTrimRange() {
        return this.trimRange;
      },
      getPlaybackUrlScope() {
        return scope;
      },
      videoRecorder: {
        getSnapshot: () => new Blob([new Uint8Array([9, 8, 7])], {type: 'video/webm'})
      },
      videoRecordingPanel: panel,
      voiceRecordingPanel: voicePanel
    };

    ctx.startVideoPlaybackFromSnapshot();
    expect(URL.createObjectURL).toHaveBeenCalledOnce();
    expect(panel.previewVideo.currentTime).toBeCloseTo(2, 2);

    // Reaching endSec (6s) loops cleanly back to startSec (2s)
    panel.previewVideo.currentTime = 6.01;
    panel.previewVideo.ontimeupdate();
    expect(panel.previewVideo.currentTime).toBeCloseTo(2, 2);

    // Falling before startSec snaps forward to startSec
    panel.previewVideo.currentTime = 0.5;
    panel.previewVideo.ontimeupdate();
    expect(panel.previewVideo.currentTime).toBeCloseTo(2, 2);

    // onended restarts loop at startSec
    panel.previewVideo.currentTime = 10;
    panel.previewVideo.onended();
    expect(panel.previewVideo.currentTime).toBeCloseTo(2, 2);
    expect(panel.previewVideo.play).toHaveBeenCalledTimes(2);

    ctx.stopVideoPlayback();
    expect(URL.revokeObjectURL).toHaveBeenCalledOnce();
  });

  it('builds clean trim metadata for trimmed round-videos and omits it when untrimmed', () => {
    expect(buildTrimMetadata({startRatio: 0, endRatio: 1, isTrimmed: false}, 12)).toBeUndefined();

    const meta = buildTrimMetadata({startRatio: 0.25, endRatio: 7 / 12, isTrimmed: true}, 12);
    expect(meta).toEqual({
      trimStart: 3,
      trimEnd: 7,
      duration: 4,
      totalDuration: 12,
      startRatio: 0.25,
      endRatio: 7 / 12
    });

    expect(formatTrimmedDuration(4)).toBe('0:04');
    expect(formatTrimmedDuration(12)).toBe('0:12');
    expect(computeMinTrimSpanRatio(12000)).toBe(0.05);
    expect(computeMinTrimSpanRatio(2000)).toBe(0.25);

    const bounds = getTrimBoundsSec({startRatio: 0.2, endRatio: 0.8}, 10);
    expect(bounds.startSec).toBeCloseTo(2, 6);
    expect(bounds.endSec).toBeCloseTo(8, 6);
    expect(bounds.durationSec).toBeCloseTo(6, 6);

    const untrimmedPayload = applyVideoTrimMetadata(
      {isRoundMessage: true, width: 400, height: 400},
      {startRatio: 0, endRatio: 1, isTrimmed: false},
      12
    );
    expect(untrimmedPayload.duration).toBe(12);
    expect(untrimmedPayload.trimStart).toBeUndefined();
    expect(untrimmedPayload.trimEnd).toBeUndefined();

    const trimmedPayload = applyVideoTrimMetadata(
      {isRoundMessage: true, width: 400, height: 400},
      {startRatio: 0.25, endRatio: 7 / 12, isTrimmed: true},
      12
    );
    expect(trimmedPayload.duration).toBe(4);
    expect(trimmedPayload.trimStart).toBe(3);
    expect(trimmedPayload.trimEnd).toBe(7);
    expect(trimmedPayload.trimRange).toEqual(meta);
  });
});
