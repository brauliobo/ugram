var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { reactive } from 'vue';
import { mountVue } from '@/vue';
import MicrophoneLevelMeter from '@/vue/call/MicrophoneLevelMeter.vue';
function createFakeTrack(stoppedTracks) {
    const track = {
        stopped: false,
        stop() {
            track.stopped = true;
            stoppedTracks.push(track);
        },
        dispatchEvent: () => true
    };
    return track;
}
export function mountMicrophoneLevelMeterE2E() {
    const mediaDevices = navigator.mediaDevices;
    const originalGetUserMedia = mediaDevices.getUserMedia;
    const originalAudioContext = Object.getOwnPropertyDescriptor(window, 'AudioContext');
    const originalRequestAnimationFrame = Object.getOwnPropertyDescriptor(window, 'requestAnimationFrame');
    const originalCancelAnimationFrame = Object.getOwnPropertyDescriptor(window, 'cancelAnimationFrame');
    const stoppedTracks = [];
    const requests = [];
    const pendingFrames = new Map();
    let nextFrame = 0;
    let currentLevel = 0;
    let activeAnalyser;
    let suspendedContexts = 0;
    Object.defineProperty(mediaDevices, 'getUserMedia', {
        configurable: true,
        value: (constraints) => __awaiter(this, void 0, void 0, function* () {
            requests.push(constraints);
            const track = createFakeTrack(stoppedTracks);
            return {
                getTracks: () => [track]
            };
        })
    });
    class FakeAudioContext {
        createMediaStreamSource() {
            return {
                connect: () => { },
                disconnect: () => { }
            };
        }
        createAnalyser() {
            activeAnalyser = {
                getByteFrequencyData(buffer) {
                    buffer.fill(0);
                    buffer[0] = currentLevel;
                }
            };
            return {
                frequencyBinCount: 4,
                fftSize: 0,
                smoothingTimeConstant: 0,
                disconnect: () => { },
                getByteFrequencyData(buffer) {
                    activeAnalyser === null || activeAnalyser === void 0 ? void 0 : activeAnalyser.getByteFrequencyData(buffer);
                }
            };
        }
        suspend() {
            suspendedContexts += 1;
            return Promise.resolve();
        }
    }
    Object.defineProperty(window, 'AudioContext', { configurable: true, value: FakeAudioContext });
    Object.defineProperty(window, 'requestAnimationFrame', {
        configurable: true,
        value: (callback) => {
            const id = ++nextFrame;
            pendingFrames.set(id, callback);
            return id;
        }
    });
    Object.defineProperty(window, 'cancelAnimationFrame', {
        configurable: true,
        value: (id) => pendingFrames.delete(id)
    });
    const options = reactive({ deviceId: 'mic-a' });
    const host = document.createElement('div');
    host.id = 'microphone-level-meter-e2e-host';
    host.dataset.vueMountOwner = 'microphone-level-meter-e2e';
    document.body.append(host);
    const mountHandle = mountVue({
        component: MicrophoneLevelMeter,
        target: host,
        props: { options }
    });
    const restore = () => {
        Object.defineProperty(mediaDevices, 'getUserMedia', {
            configurable: true,
            value: originalGetUserMedia
        });
        for (const [target, property, descriptor] of [
            [window, 'AudioContext', originalAudioContext],
            [window, 'requestAnimationFrame', originalRequestAnimationFrame],
            [window, 'cancelAnimationFrame', originalCancelAnimationFrame]
        ]) {
            if (descriptor)
                Object.defineProperty(target, property, descriptor);
            else
                delete target[property];
        }
    };
    const driver = {
        setAmplitude(level) {
            currentLevel = level;
            const callback = pendingFrames.values().next().value;
            if (callback) {
                const id = pendingFrames.keys().next().value;
                pendingFrames.delete(id);
                callback(0);
            }
        },
        setDevice(deviceId) {
            options.deviceId = deviceId;
        },
        getState() {
            return {
                requests: requests.length,
                deviceIds: requests.map((request) => {
                    var _a;
                    const deviceId = (_a = request.audio) === null || _a === void 0 ? void 0 : _a.deviceId;
                    return typeof deviceId === 'object' && deviceId !== null && 'exact' in deviceId ?
                        deviceId.exact : deviceId;
                }),
                stoppedTracks: stoppedTracks.length,
                suspendedContexts,
                active: Boolean(activeAnalyser)
            };
        },
        destroy() {
            mountHandle.unmount();
            host.remove();
            restore();
            delete window.__microphoneLevelMeterVueE2E;
        }
    };
    window.__microphoneLevelMeterVueE2E = driver;
    window.addEventListener('beforeunload', driver.destroy, { once: true });
}
