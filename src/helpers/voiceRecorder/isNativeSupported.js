// Standalone, dependency-free feature detection for the WebCodecs-based voice
// recorder. Lives in its own file so that callers (e.g. bootstrapIm) can
// branch on native support WITHOUT pulling the recorder implementation,
// the OGG muxer, or the AudioWorklet source into their bundle.
export default function isNativeVoiceRecorderSupported() {
    var _a;
    return typeof AudioEncoder !== 'undefined' &&
        typeof AudioData !== 'undefined' &&
        typeof AudioWorkletNode !== 'undefined' &&
        typeof AudioContext !== 'undefined' &&
        !!((_a = navigator.mediaDevices) === null || _a === void 0 ? void 0 : _a.getUserMedia);
}
