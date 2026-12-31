var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createCallSettingsController, createCallSettingsState, normalizeCallOutputVolume } from '@components/call/callSettingsController';
import {BACKEND_EVENTS} from '@backend';
function createSettingsAdapter(initial) {
    let settings = structuredClone(initial);
    const listeners = new Set();
    const adapter = {
        getSnapshot: () => settings,
        set: vi.fn(),
        setPath: (path, value) => __awaiter(this, void 0, void 0, function* () {
            if (path[0] === 'callDevices') {
                settings = Object.assign(Object.assign({}, settings), { callDevices: Object.assign(Object.assign({}, settings.callDevices), { [path[1]]: value }) });
            }
            listeners.forEach((listener) => listener({ settings }));
        }),
        subscribe: (listener, lifecycle) => {
            listeners.add(listener);
            lifecycle.onDispose(() => listeners.delete(listener));
            return () => listeners.delete(listener);
        }
    };
    return { adapter, getSettings: () => settings };
}
function createMediaDevices(devices) {
    const listeners = new Set();
    const mediaDevices = {
        enumerateDevices: vi.fn(() => __awaiter(this, void 0, void 0, function* () { return devices; })),
        addEventListener: vi.fn((_type, listener) => listeners.add(listener)),
        removeEventListener: vi.fn((_type, listener) => listeners.delete(listener)),
        dispatchDeviceChange: () => listeners.forEach((listener) => listener())
    };
    return mediaDevices;
}
function createEventSource() {
    let groupCallUpdate;
    const eventSource = {
        addEventListener: vi.fn((name, listener) => {
            if (name === BACKEND_EVENTS.GROUP_CALL_UPDATE)
                groupCallUpdate = listener;
        }),
        removeEventListener: vi.fn(() => {
            groupCallUpdate = undefined;
        }),
        dispatchGroupCallUpdate: (call) => groupCallUpdate === null || groupCallUpdate === void 0 ? void 0 : groupCallUpdate(call)
    };
    return eventSource;
}
function createGroupCallOptions(joinMuted = false) {
    const instance = {
        id: 42,
        chatId: 100,
        groupCall: { pFlags: { join_muted: joinMuted } },
        isSharingAudio: true,
        setOutputDeviceId: vi.fn(),
        setInputAudioDeviceId: vi.fn(() => __awaiter(this, void 0, void 0, function* () { })),
        hangUp: vi.fn()
    };
    return { mode: 'groupCall', instance, canManage: true };
}
function createP2pOptions() {
    const instance = {
        isSharingAudio: false,
        setOutputDeviceId: vi.fn(),
        setInputAudioDeviceId: vi.fn(() => __awaiter(this, void 0, void 0, function* () { })),
        hangUp: vi.fn()
    };
    return { mode: 'p2p', instance };
}
afterEach(() => {
    vi.restoreAllMocks();
});
describe('call settings controller', () => {
    it('keeps group-only join-muted state synchronized with devices and updates', () => __awaiter(void 0, void 0, void 0, function* () {
        const options = createGroupCallOptions();
        const { adapter } = createSettingsAdapter({
            callDevices: {
                speakerId: 'speaker-a',
                microphoneId: 'mic-a',
                cameraId: '',
                noiseSuppression: true
            }
        });
        const devices = createMediaDevices([
            { kind: 'audiooutput', deviceId: 'speaker-a', label: 'Desk speakers' },
            { kind: 'audioinput', deviceId: 'mic-a', label: 'Desk microphone' }
        ]);
        const eventSource = createEventSource();
        const state = createCallSettingsState(options, adapter.getSnapshot());
        const controller = createCallSettingsController({
            options,
            state,
            settingsAdapter: adapter,
            mediaDevices: devices,
            eventSource: eventSource,
            toggleGroupCallSettings: vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { }))
        });
        controller.start();
        yield controller.refreshDevices();
        expect(state.joinMuted).toBe(false);
        expect(controller.getDeviceLabel('audiooutput', 'speaker-a', 'Default')).toBe('Desk speakers');
        expect(controller.getDeviceLabel('audioinput', 'missing', 'Default')).toBe('Default');
        expect(devices.addEventListener).toHaveBeenCalledOnce();
        eventSource.dispatchGroupCallUpdate({ id: 42, pFlags: { join_muted: true } });
        expect(state.joinMuted).toBe(true);
        controller.setDevice('microphone', 'mic-b');
        yield Promise.resolve();
        expect(state.microphoneId).toBe('mic-b');
        expect(options.instance.setInputAudioDeviceId).toHaveBeenCalledWith('mic-b');
        expect(adapter.getSnapshot().callDevices.microphoneId).toBe('mic-b');
        controller.syncSettings({
            callDevices: {
                speakerId: 'speaker-b',
                microphoneId: 'mic-c',
                noiseSuppression: false
            }
        });
        expect(state.speakerId).toBe('speaker-b');
        expect(state.microphoneId).toBe('mic-c');
        expect(state.noiseSuppression).toBe(false);
        controller.dispose();
        expect(devices.removeEventListener).toHaveBeenCalledOnce();
        expect(eventSource.removeEventListener).toHaveBeenCalledOnce();
    }));
    it('optimistically toggles noise suppression and rolls back a rejected join-muted update', () => __awaiter(void 0, void 0, void 0, function* () {
        const options = createGroupCallOptions();
        const { adapter } = createSettingsAdapter({ callDevices: { noiseSuppression: true } });
        const toggleGroupCallSettings = vi.fn(() => __awaiter(void 0, void 0, void 0, function* () {
            throw new Error('offline');
        }));
        vi.spyOn(console, 'error').mockImplementation(() => { });
        const state = createCallSettingsState(options, adapter.getSnapshot());
        const controller = createCallSettingsController({
            options,
            state,
            settingsAdapter: adapter,
            toggleGroupCallSettings
        });
        controller.toggleNoiseSuppression(false);
        yield Promise.resolve();
        expect(state.noiseSuppression).toBe(false);
        expect(adapter.getSnapshot().callDevices.noiseSuppression).toBe(false);
        yield controller.toggleJoinMuted(true);
        expect(toggleGroupCallSettings).toHaveBeenCalledWith(42, { joinMuted: true });
        expect(state.joinMuted).toBe(false);
        controller.dispose();
    }));
    it('does not expose group-only state or actions for a peer-to-peer call', () => __awaiter(void 0, void 0, void 0, function* () {
        const options = createP2pOptions();
        const { adapter } = createSettingsAdapter({ callDevices: {} });
        const toggleGroupCallSettings = vi.fn();
        const state = createCallSettingsState(options, adapter.getSnapshot());
        const controller = createCallSettingsController({
            options,
            state,
            settingsAdapter: adapter,
            toggleGroupCallSettings
        });
        expect(state.joinMuted).toBe(false);
        yield controller.toggleJoinMuted(true);
        expect(toggleGroupCallSettings).not.toHaveBeenCalled();
        expect(state.joinMuted).toBe(false);
        controller.dispose();
    }));
    it('applies, clamps, syncs, and persists live call output audio volume', () => __awaiter(void 0, void 0, void 0, function* () {
        const remoteAudio = { volume: 1, muted: false };
        const localMutedVideo = { volume: 1, muted: true };
        const options = createP2pOptions();
        options.instance.elements = new Map([
            ['output-audio', remoteAudio],
            ['input-video', localMutedVideo]
        ]);
        const { adapter } = createSettingsAdapter({ callDevices: { speakerVolume: 0.65 } });
        const state = createCallSettingsState(options, adapter.getSnapshot());
        const controller = createCallSettingsController({
            options,
            state,
            settingsAdapter: adapter
        });
        expect(state.speakerVolume).toBe(0.65);
        expect(normalizeCallOutputVolume(1.8)).toBe(1);
        expect(normalizeCallOutputVolume(-0.2)).toBe(0);
        expect(normalizeCallOutputVolume('bad')).toBe(1);

        controller.start();
        expect(remoteAudio.volume).toBe(0.65);
        expect(localMutedVideo.volume).toBe(1);

        controller.setSpeakerVolume(0.35);
        yield Promise.resolve();
        expect(state.speakerVolume).toBe(0.35);
        expect(remoteAudio.volume).toBe(0.35);
        expect(adapter.getSnapshot().callDevices.speakerVolume).toBe(0.35);

        controller.syncSettings({ callDevices: { speakerVolume: 0.9 } });
        expect(state.speakerVolume).toBe(0.9);
        expect(remoteAudio.volume).toBe(0.9);
        controller.dispose();
    }));
});
