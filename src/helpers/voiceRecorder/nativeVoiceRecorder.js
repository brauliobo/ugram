// Native voice recorder built on the standard web platform — no WASM:
//   getUserMedia → AudioContext(48k) → AudioWorklet (PCM tap) →
//     WebCodecs AudioEncoder (opus) → OGG/Opus muxer.
//
// Mirrors the parts of the opus-recorder API that input.ts uses, so the
// caller can swap implementations without conditionals at the use site.
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import OggOpusWriter from './oggOpusWriter';
import isNativeVoiceRecorderSupported from './isNativeSupported';
import getStream from '@lib/calls/helpers/getStream';
export { isNativeVoiceRecorderSupported };
const WORKLET_SOURCE = `
class VoiceCaptureProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super();
    const opts = (options && options.processorOptions) || {};
    this.bufferSize = opts.bufferSize || 2048;
    this.buffer = new Float32Array(this.bufferSize);
    this.bufferIndex = 0;
  }
  process(inputs) {
    const input = inputs[0];
    if(!input || !input[0] || input[0].length === 0) return true;
    const channel = input[0];
    let i = 0;
    while(i < channel.length) {
      const remaining = this.bufferSize - this.bufferIndex;
      const toCopy = remaining < (channel.length - i) ? remaining : (channel.length - i);
      this.buffer.set(channel.subarray(i, i + toCopy), this.bufferIndex);
      this.bufferIndex += toCopy;
      i += toCopy;
      if(this.bufferIndex === this.bufferSize) {
        this.port.postMessage(this.buffer.slice(0));
        this.bufferIndex = 0;
      }
    }
    return true;
  }
}
registerProcessor('voice-capture-processor', VoiceCaptureProcessor);
`;
const WORKLET_PROCESSOR_NAME = 'voice-capture-processor';
const WORKLET_BUFFER_SIZE = 2048;
const ENCODER_SAMPLE_RATE = 48000;
const DEFAULT_BITRATE = 32000;
const DEFAULT_FRAME_DURATION_US = 20000;
const DEFAULT_OPUS_FRAME_SAMPLES = (DEFAULT_FRAME_DURATION_US * ENCODER_SAMPLE_RATE) / 1000000;
class NativeVoiceRecorder {
    constructor(config = {}) {
        var _a, _b, _c, _d;
        this.state = 'inactive';
        this.onstart = () => { };
        this.onstop = () => { };
        this.onpause = () => { };
        this.onresume = () => { };
        this.ondataavailable = () => { };
        this.encoderTimestampUs = 0;
        this.opusHeadCaptured = false;
        this.config = {
            encoderSampleRate: (_a = config.encoderSampleRate) !== null && _a !== void 0 ? _a : ENCODER_SAMPLE_RATE,
            numberOfChannels: (_b = config.numberOfChannels) !== null && _b !== void 0 ? _b : 1,
            encoderBitRate: (_c = config.encoderBitRate) !== null && _c !== void 0 ? _c : DEFAULT_BITRATE,
            mediaTrackConstraints: (_d = config.mediaTrackConstraints) !== null && _d !== void 0 ? _d : true
        };
    }
    // Choose the microphone to record with (empty/undefined = OS default). The
    // caller passes the user's pick from Settings → Speakers and Camera
    // (appSettings.callDevices.microphoneId), same source as calls. Applied on the
    // next start().
    setMicrophoneId(microphoneId) {
        this.config.mediaTrackConstraints = microphoneId ? { deviceId: { exact: microphoneId } } : true;
    }
    start() {
        return __awaiter(this, void 0, void 0, function* () {
            if (this.state !== 'inactive')
                return;
            // Reuse the call stack's getUserMedia chokepoint: if the selected mic is
            // gone it strips the deviceId, clears the stale appSettings.callDevices.
            // microphoneId and retries on the OS default — same self-healing as calls.
            this.stream = yield getStream({ audio: this.config.mediaTrackConstraints });
            this.audioContext = new AudioContext({ sampleRate: this.config.encoderSampleRate });
            this.sourceNode = this.audioContext.createMediaStreamSource(this.stream);
            const blob = new Blob([WORKLET_SOURCE], { type: 'application/javascript' });
            const workletUrl = URL.createObjectURL(blob);
            try {
                yield this.audioContext.audioWorklet.addModule(workletUrl);
            }
            finally {
                URL.revokeObjectURL(workletUrl);
            }
            this.workletNode = new AudioWorkletNode(this.audioContext, WORKLET_PROCESSOR_NAME, {
                numberOfInputs: 1,
                numberOfOutputs: 1,
                outputChannelCount: [this.config.numberOfChannels],
                processorOptions: { bufferSize: WORKLET_BUFFER_SIZE }
            });
            this.writer = new OggOpusWriter({
                channels: this.config.numberOfChannels,
                inputSampleRate: this.config.encoderSampleRate
            });
            this.encoder = new AudioEncoder({
                output: (chunk, metadata) => this.onEncoderChunk(chunk, metadata),
                error: (err) => console.error('[NativeVoiceRecorder] encoder error:', err)
            });
            this.encoder.configure({
                codec: 'opus',
                sampleRate: this.config.encoderSampleRate,
                numberOfChannels: this.config.numberOfChannels,
                bitrate: this.config.encoderBitRate
            });
            this.workletNode.port.onmessage = (e) => this.onWorkletMessage(e.data);
            this.sourceNode.connect(this.workletNode);
            // AudioWorkletNode needs a downstream consumer for process() to be called;
            // outputs are silent (we never write to them).
            this.workletNode.connect(this.audioContext.destination);
            this.state = 'recording';
            this.encoderTimestampUs = 0;
            this.opusHeadCaptured = false;
            this.onstart();
        });
    }
    onWorkletMessage(samples) {
        if (this.state !== 'recording')
            return;
        if (this.notifySamples)
            this.notifySamples(samples);
        const numberOfFrames = samples.length / this.config.numberOfChannels;
        const audioData = new AudioData({
            format: 'f32-planar',
            sampleRate: this.config.encoderSampleRate,
            numberOfFrames,
            numberOfChannels: this.config.numberOfChannels,
            timestamp: this.encoderTimestampUs,
            data: samples.slice()
        });
        this.encoderTimestampUs += (numberOfFrames * 1000000) / this.config.encoderSampleRate;
        try {
            this.encoder.encode(audioData);
        }
        catch (err) {
            console.error('[NativeVoiceRecorder] encode error:', err);
        }
        audioData.close();
    }
    onEncoderChunk(chunk, metadata) {
        var _a, _b;
        if (!this.opusHeadCaptured && ((_a = metadata === null || metadata === void 0 ? void 0 : metadata.decoderConfig) === null || _a === void 0 ? void 0 : _a.description)) {
            const desc = metadata.decoderConfig.description;
            let bytes;
            if (desc instanceof ArrayBuffer) {
                bytes = new Uint8Array(desc);
            }
            else {
                const view = desc;
                bytes = new Uint8Array(view.buffer, view.byteOffset, view.byteLength);
            }
            this.writer.setOpusHead(bytes);
            this.opusHeadCaptured = true;
        }
        const data = new Uint8Array(chunk.byteLength);
        chunk.copyTo(data);
        const durationUs = (_b = chunk.duration) !== null && _b !== void 0 ? _b : DEFAULT_FRAME_DURATION_US;
        const durationSamples = Math.round((durationUs * ENCODER_SAMPLE_RATE) / 1000000) || DEFAULT_OPUS_FRAME_SAMPLES;
        this.writer.writePacket(data, durationSamples);
    }
    // Pause keeps the worklet → encoder pipeline wired up but ignores incoming
    // PCM samples. The encoder is flushed so the OGG snapshot is playable.
    pause() {
        return __awaiter(this, void 0, void 0, function* () {
            if (this.state !== 'recording')
                return;
            this.state = 'paused';
            if (this.encoder && this.encoder.state !== 'closed') {
                try {
                    yield this.encoder.flush();
                }
                catch (e) { }
            }
            this.onpause();
        });
    }
    resume() {
        if (this.state !== 'paused')
            return;
        this.state = 'recording';
        this.onresume();
    }
    // Build a playable OGG of everything captured so far without ending the
    // recording. Used to preview the in-progress voice message during pause.
    getSnapshot() {
        return this.writer ? this.writer.snapshot() : new Uint8Array(0);
    }
    stop() {
        return __awaiter(this, void 0, void 0, function* () {
            var _a;
            if (this.state === 'inactive')
                return;
            this.state = 'inactive';
            try {
                (_a = this.sourceNode) === null || _a === void 0 ? void 0 : _a.disconnect();
            }
            catch (e) { }
            if (this.workletNode) {
                try {
                    this.workletNode.disconnect();
                }
                catch (e) { }
                this.workletNode.port.onmessage = null;
            }
            if (this.stream) {
                this.stream.getTracks().forEach((t) => t.stop());
            }
            if (this.encoder && this.encoder.state !== 'closed') {
                try {
                    yield this.encoder.flush();
                }
                catch (e) {
                    console.error('[NativeVoiceRecorder] flush error:', e);
                }
                try {
                    this.encoder.close();
                }
                catch (e) { }
            }
            const ogg = this.writer ? this.writer.finalize() : new Uint8Array(0);
            if (this.audioContext && this.audioContext.state !== 'closed') {
                try {
                    yield this.audioContext.close();
                }
                catch (e) { }
            }
            this.ondataavailable(ogg);
            this.onstop();
        });
    }
}
NativeVoiceRecorder.isSupported = isNativeVoiceRecorderSupported;
export default NativeVoiceRecorder;
