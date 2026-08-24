var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import getAudioConstraints from '@lib/calls/helpers/getAudioConstraints';
import acquireStream from '@lib/calls/helpers/acquireStream';
export function getPeakAmplitude(buffer) {
    let peak = 0;
    for (let i = 0; i < buffer.length; i++) {
        if (buffer[i] > peak)
            peak = buffer[i];
    }
    return peak / 255;
}
function createDefaultAudioContext() {
    const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
    return new AudioContextConstructor();
}
export function createMicrophoneLevelMeterController(options) {
    const acquire = options.acquireStream || acquireStream;
    const getConstraints = options.getAudioConstraints || getAudioConstraints;
    const createContext = options.createAudioContext || createDefaultAudioContext;
    const requestFrame = options.requestAnimationFrame || window.requestAnimationFrame.bind(window);
    const cancelFrame = options.cancelAnimationFrame || window.cancelAnimationFrame.bind(window);
    let raf;
    let context;
    let source;
    let analyser;
    let acquisition;
    let buffer;
    let disposed = false;
    const teardown = () => {
        if (raf !== undefined) {
            cancelFrame(raf);
            raf = undefined;
        }
        if (source) {
            try {
                source.disconnect();
            }
            catch (_) { }
            source = undefined;
        }
        if (analyser) {
            try {
                analyser.disconnect();
            }
            catch (_) { }
            analyser = undefined;
        }
        acquisition === null || acquisition === void 0 ? void 0 : acquisition.dispose();
        acquisition = undefined;
        buffer = undefined;
        if (context) {
            context.suspend().catch(() => { });
            context = undefined;
        }
        options.setAmplitude(0);
    };
    const start = (deviceId) => __awaiter(this, void 0, void 0, function* () {
        if (disposed)
            return;
        teardown();
        options.setError(undefined);
        const current = acquisition = acquire({
            audio: getConstraints(deviceId)
        });
        let stream;
        try {
            stream = yield current.promise;
        }
        catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            options.setError(message);
            return;
        }
        if (!stream || disposed)
            return;
        context = createContext();
        source = context.createMediaStreamSource(stream);
        analyser = context.createAnalyser();
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.2;
        source.connect(analyser);
        buffer = new Uint8Array(analyser.frequencyBinCount);
        const tick = () => {
            if (!analyser || !buffer || disposed)
                return;
            analyser.getByteFrequencyData(buffer);
            options.setAmplitude(getPeakAmplitude(buffer));
            raf = requestFrame(tick);
        };
        tick();
    });
    const dispose = () => {
        if (disposed)
            return;
        disposed = true;
        teardown();
    };
    return { start, dispose };
}
