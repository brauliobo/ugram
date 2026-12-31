var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { mountVueRegion } from '@/vue';
import CallSettingsPopup from '@/vue/call/CallSettingsPopup.vue';
import {BACKEND_EVENTS} from '@backend';
function createSettingsAdapter() {
    let settings = {
        callDevices: {
            speakerId: 'speaker-a',
            microphoneId: 'mic-a',
            cameraId: 'camera-a',
            noiseSuppression: true
        }
    };
    const listeners = new Set();
    const adapter = {
        getSnapshot: () => settings,
        set: (() => Promise.resolve()),
        setPath: (path, value) => __awaiter(this, void 0, void 0, function* () {
            if (path[0] !== 'callDevices')
                return;
            settings = Object.assign(Object.assign({}, settings), { callDevices: Object.assign(Object.assign({}, settings.callDevices), { [path[1]]: value }) });
            listeners.forEach((listener) => listener({
                key: path.join('.'),
                value,
                settings: settings
            }));
        }),
        subscribe: (listener, lifecycle) => {
            listeners.add(listener);
            lifecycle.onDispose(() => listeners.delete(listener));
            return () => listeners.delete(listener);
        }
    };
    return adapter;
}
function createTrack(kind, stoppedTracks) {
    return {
        kind,
        label: kind === 'video' ? 'Front Camera' : 'Desk microphone',
        enabled: true,
        stop() {
            stoppedTracks.count += 1;
        },
        getSettings: () => kind === 'video' ? { facingMode: 'user' } : {},
        getCapabilities: () => kind === 'video' ? { facingMode: ['user'] } : {},
        dispatchEvent: () => true
    };
}
function createMediaHarness() {
    const stoppedTracks = { count: 0 };
    const requests = [];
    const devices = [
        { kind: 'audiooutput', deviceId: 'speaker-a', label: 'Desk speakers', groupId: 'group-a' },
        { kind: 'audioinput', deviceId: 'mic-a', label: 'Desk microphone', groupId: 'group-a' },
        { kind: 'videoinput', deviceId: 'camera-a', label: 'Front Camera', groupId: 'group-a' }
    ];
    const deviceListeners = new Set();
    const mediaDevices = {
        enumerateDevices: () => __awaiter(this, void 0, void 0, function* () { return devices; }),
        getSupportedConstraints: () => ({
            echoCancellation: true,
            autoGainControl: true,
            noiseSuppression: true
        }),
        getUserMedia: (constraints) => __awaiter(this, void 0, void 0, function* () {
            requests.push(constraints);
            const tracks = [
                constraints.audio ? createTrack('audio', stoppedTracks) : undefined,
                constraints.video ? createTrack('video', stoppedTracks) : undefined
            ].filter(Boolean);
            return {
                getTracks: () => tracks,
                getAudioTracks: () => tracks.filter((track) => track.kind === 'audio'),
                getVideoTracks: () => tracks.filter((track) => track.kind === 'video')
            };
        }),
        addEventListener: (_type, listener) => deviceListeners.add(listener),
        removeEventListener: (_type, listener) => deviceListeners.delete(listener)
    };
    return {
        mediaDevices,
        mediaDevicesPort: mediaDevices,
        requests,
        stoppedTracks
    };
}
function createEventSource() {
    const listeners = new Set();
    return {
        source: {
            addEventListener: (name, listener) => {
                if (name === BACKEND_EVENTS.GROUP_CALL_UPDATE)
                    listeners.add(listener);
            },
            removeEventListener: (_name, listener) => listeners.delete(listener)
        },
        dispatch(call) {
            listeners.forEach((listener) => listener(call));
        }
    };
}
function createAudioContextHarness() {
    const originalAudioContext = Object.getOwnPropertyDescriptor(window, 'AudioContext');
    const originalRequestAnimationFrame = Object.getOwnPropertyDescriptor(window, 'requestAnimationFrame');
    const originalCancelAnimationFrame = Object.getOwnPropertyDescriptor(window, 'cancelAnimationFrame');
    class FakeAudioContext {
        createMediaStreamSource() {
            return {
                connect: () => { },
                disconnect: () => { }
            };
        }
        createAnalyser() {
            return {
                frequencyBinCount: 4,
                fftSize: 0,
                smoothingTimeConstant: 0,
                connect: () => { },
                disconnect: () => { },
                getByteFrequencyData: (buffer) => buffer.fill(0)
            };
        }
        suspend() {
            return Promise.resolve();
        }
    }
    Object.defineProperty(window, 'AudioContext', { configurable: true, value: FakeAudioContext });
    Object.defineProperty(window, 'requestAnimationFrame', {
        configurable: true,
        value: () => 1
    });
    Object.defineProperty(window, 'cancelAnimationFrame', {
        configurable: true,
        value: () => { }
    });
    return () => {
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
}
function createMediaElementHarness() {
    const originalSrcObject = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'srcObject');
    const values = new WeakMap();
    Object.defineProperty(HTMLMediaElement.prototype, 'srcObject', {
        configurable: true,
        get() {
            return values.get(this) || null;
        },
        set(value) {
            values.set(this, value);
        }
    });
    return () => {
        if (originalSrcObject)
            Object.defineProperty(HTMLMediaElement.prototype, 'srcObject', originalSrcObject);
        else
            delete HTMLMediaElement.prototype.srcObject;
    };
}
export function mountCallSettingsE2E() {
    const originalMediaDevices = navigator.mediaDevices;
    const restoreAudioContext = createAudioContextHarness();
    const restoreMediaElement = createMediaElementHarness();
    const media = createMediaHarness();
    Object.defineProperty(navigator, 'mediaDevices', {
        configurable: true,
        value: media.mediaDevices
    });
    const eventSource = createEventSource();
    const settingsAdapter = createSettingsAdapter();
    const groupInstance = {
        id: 42,
        chatId: 100,
        groupCall: { pFlags: { join_muted: true } },
        isSharingAudio: true,
        setOutputDeviceId: () => { },
        setInputAudioDeviceId: () => __awaiter(this, void 0, void 0, function* () { }),
        hangUp: () => { }
    };
    const p2pInstance = {
        isSharingAudio: true,
        setOutputDeviceId: () => { },
        setInputAudioDeviceId: () => __awaiter(this, void 0, void 0, function* () { }),
        hangUp: () => { }
    };
    const toggleGroupCallSettings = (_id, next) => __awaiter(this, void 0, void 0, function* () {
        groupInstance.groupCall.pFlags.join_muted = next.joinMuted;
        eventSource.dispatch(groupInstance.groupCall);
    });
    const groupOptions = {
        mode: 'groupCall',
        instance: groupInstance,
        canManage: true
    };
    const p2pOptions = {
        mode: 'p2p',
        instance: p2pInstance
    };
    const showDevicePicker = (options) => {
        const popup = document.createElement('div');
        popup.className = 'rtmp-output-popup';
        popup.dataset.deviceKind = options.kind;
        const close = document.createElement('button');
        close.className = 'popup-close';
        close.type = 'button';
        close.addEventListener('click', () => popup.remove());
        popup.append(close);
        document.body.append(popup);
    };
    const groupHost = document.createElement('div');
    const p2pHost = document.createElement('div');
    groupHost.className = 'call-settings-e2e-host';
    p2pHost.className = 'call-settings-e2e-host';
    groupHost.id = 'call-settings-e2e-group-host';
    p2pHost.id = 'call-settings-e2e-p2p-host';
    groupHost.dataset.vueMountOwner = 'call-settings-e2e';
    p2pHost.dataset.vueMountOwner = 'call-settings-e2e';
    document.body.append(groupHost, p2pHost);
    const mount = (options, target) => mountVueRegion({
        component: CallSettingsPopup,
        target,
        props: {
            options,
            onClose: () => { },
            settingsAdapter,
            eventSource: eventSource.source,
            mediaDevices: media.mediaDevicesPort,
            toggleGroupCallSettings,
            showDevicePicker
        }
    });
    const groupMount = mount(groupOptions, groupHost);
    const p2pMount = mount(p2pOptions, p2pHost);
    let destroyed = false;
    const destroy = () => {
        if (destroyed)
            return;
        destroyed = true;
        groupMount.unmount();
        p2pMount.unmount();
        groupHost.remove();
        p2pHost.remove();
        Object.defineProperty(navigator, 'mediaDevices', {
            configurable: true,
            value: originalMediaDevices
        });
        restoreAudioContext();
        restoreMediaElement();
        delete window.__callSettingsVueE2E;
    };
    const driver = {
        getState() {
            return {
                requests: media.requests.length,
                stoppedTracks: media.stoppedTracks.count,
                groupJoinMuted: groupInstance.groupCall.pFlags.join_muted
            };
        },
        toggleJoinMuted() {
            eventSource.dispatch({ id: 42, pFlags: { join_muted: false } });
        },
        destroy
    };
    window.__callSettingsVueE2E = driver;
    window.addEventListener('beforeunload', destroy, { once: true });
}
