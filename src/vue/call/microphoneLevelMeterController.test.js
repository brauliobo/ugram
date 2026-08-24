var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { createMicrophoneLevelMeterController, getPeakAmplitude } from '@/vue/call/microphoneLevelMeterController';
function deferred() {
    let resolve;
    let reject;
    const promise = new Promise((resolvePromise, rejectPromise) => {
        resolve = resolvePromise;
        reject = rejectPromise;
    });
    return { promise, resolve: resolve, reject: reject };
}
function createAudioHarness() {
    const frames = new Map();
    let nextFrame = 0;
    const analyser = {
        frequencyBinCount: 4,
        fftSize: 0,
        smoothingTimeConstant: 0,
        disconnect: vi.fn(),
        getByteFrequencyData: vi.fn((buffer) => {
            buffer[0] = 0;
            buffer[1] = 128;
            buffer[2] = 16;
            buffer[3] = 0;
        })
    };
    const source = {
        connect: vi.fn(),
        disconnect: vi.fn()
    };
    const context = {
        createMediaStreamSource: vi.fn(() => source),
        createAnalyser: vi.fn(() => analyser),
        suspend: vi.fn(() => Promise.resolve())
    };
    return {
        analyser,
        source,
        context,
        requestAnimationFrame: (callback) => {
            const id = ++nextFrame;
            frames.set(id, callback);
            return id;
        },
        cancelAnimationFrame: (id) => frames.delete(id),
        flushFrame() {
            const [id, callback] = frames.entries().next().value || [];
            if (id !== undefined) {
                frames.delete(id);
                callback === null || callback === void 0 ? void 0 : callback(0);
            }
        }
    };
}
function createAcquisition(promise, dispose = vi.fn()) {
    return { promise, dispose };
}
describe('microphoneLevelMeterController', () => {
    it('normalizes the loudest analyser bin into the meter range', () => {
        expect(getPeakAmplitude(new Uint8Array([0, 64, 255, 120]))).toBe(1);
        expect(getPeakAmplitude(new Uint8Array([0, 64, 128, 120]))).toBe(128 / 255);
    });
    it('acquires with the selected device, renders amplitude, and disposes audio resources', () => __awaiter(void 0, void 0, void 0, function* () {
        const audio = createAudioHarness();
        const stream = {};
        const acquisition = createAcquisition(Promise.resolve(stream));
        const acquire = vi.fn(() => acquisition);
        const getConstraints = vi.fn((deviceId) => ({ deviceId }));
        const amplitudes = [];
        const controller = createMicrophoneLevelMeterController({
            setAmplitude: (value) => amplitudes.push(value),
            setError: vi.fn(),
            acquireStream: acquire,
            getAudioConstraints: getConstraints,
            createAudioContext: () => audio.context,
            requestAnimationFrame: audio.requestAnimationFrame,
            cancelAnimationFrame: audio.cancelAnimationFrame
        });
        yield controller.start('mic-a');
        audio.flushFrame();
        expect(getConstraints).toHaveBeenCalledWith('mic-a');
        expect(acquire).toHaveBeenCalledWith({ audio: { deviceId: 'mic-a' } });
        expect(amplitudes[amplitudes.length - 1]).toBe(128 / 255);
        expect(audio.analyser.fftSize).toBe(256);
        expect(audio.analyser.smoothingTimeConstant).toBe(0.2);
        controller.dispose();
        expect(acquisition.dispose).toHaveBeenCalledOnce();
        expect(audio.source.disconnect).toHaveBeenCalledOnce();
        expect(audio.analyser.disconnect).toHaveBeenCalledOnce();
        expect(audio.context.suspend).toHaveBeenCalledOnce();
    }));
    it('disposes the old acquisition before reacquiring a changed device', () => __awaiter(void 0, void 0, void 0, function* () {
        const audio = createAudioHarness();
        const first = deferred();
        const second = deferred();
        const firstAcquisition = createAcquisition(first.promise);
        const secondAcquisition = createAcquisition(second.promise);
        const acquire = vi.fn()
            .mockReturnValueOnce(firstAcquisition)
            .mockReturnValueOnce(secondAcquisition);
        const controller = createMicrophoneLevelMeterController({
            setAmplitude: vi.fn(),
            setError: vi.fn(),
            acquireStream: acquire,
            getAudioConstraints: (deviceId) => ({ deviceId }),
            createAudioContext: () => audio.context,
            requestAnimationFrame: audio.requestAnimationFrame,
            cancelAnimationFrame: audio.cancelAnimationFrame
        });
        const firstStart = controller.start('mic-a');
        const secondStart = controller.start('mic-b');
        expect(firstAcquisition.dispose).toHaveBeenCalledOnce();
        first.resolve({});
        second.resolve({});
        yield Promise.all([firstStart, secondStart]);
        expect(acquire).toHaveBeenNthCalledWith(1, { audio: { deviceId: 'mic-a' } });
        expect(acquire).toHaveBeenNthCalledWith(2, { audio: { deviceId: 'mic-b' } });
        expect(secondAcquisition.dispose).not.toHaveBeenCalled();
        controller.dispose();
        expect(secondAcquisition.dispose).toHaveBeenCalledOnce();
    }));
    it('reports real acquisition errors and does not create audio resources', () => __awaiter(void 0, void 0, void 0, function* () {
        const error = new Error('microphone unavailable');
        const setError = vi.fn();
        const createAudioContext = vi.fn();
        const controller = createMicrophoneLevelMeterController({
            setAmplitude: vi.fn(),
            setError,
            acquireStream: () => createAcquisition(Promise.reject(error)),
            getAudioConstraints: () => ({}),
            createAudioContext
        });
        yield controller.start();
        expect(setError).toHaveBeenLastCalledWith('microphone unavailable');
        expect(createAudioContext).not.toHaveBeenCalled();
    }));
});
