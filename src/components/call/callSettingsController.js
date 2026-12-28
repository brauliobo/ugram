import { createAdapterLifecycle } from '@/vue/adapters/lifecycle';
import { subscribeToRootScopeEvent } from '@/vue/adapters/rootScope';
import { getDeviceLabel, getDeviceSettingKey } from '@components/vueTabs/speakersAndCameraModel';
export function normalizeCallOutputVolume(volume) {
    const numeric = Number(volume);
    if(!Number.isFinite(numeric)) return 1;
    return Math.min(1, Math.max(0, Math.round(numeric * 100) / 100));
}
export function applyCallOutputVolume(instance, volume) {
    const normalized = normalizeCallOutputVolume(volume);
    if(!instance) return normalized;
    instance.outputVolume = normalized;
    if(typeof instance.setOutputVolume === 'function') {
        instance.setOutputVolume(normalized);
    }
    if(instance.elements && typeof instance.elements[Symbol.iterator] === 'function') {
        for(const entry of instance.elements) {
            const element = Array.isArray(entry) ? entry[1] : entry;
            if(element && typeof element.volume === 'number' && !element.muted) {
                element.volume = normalized;
            }
        }
    }
    if(instance.outputAudioElement && typeof instance.outputAudioElement.volume === 'number') {
        instance.outputAudioElement.volume = normalized;
    }
    if(instance.audioElement && typeof instance.audioElement.volume === 'number') {
        instance.audioElement.volume = normalized;
    }
    return normalized;
}
export function createCallSettingsState(options, settings) {
    var _a, _b, _c, _d, _e;
    const groupCall = options.mode === 'groupCall' ? options.instance.groupCall : undefined;
    return {
        speakerId: ((_a = settings.callDevices) === null || _a === void 0 ? void 0 : _a.speakerId) || '',
        speakerVolume: normalizeCallOutputVolume(settings.callDevices?.speakerVolume),
        microphoneId: ((_b = settings.callDevices) === null || _b === void 0 ? void 0 : _b.microphoneId) || '',
        noiseSuppression: (_d = (_c = settings.callDevices) === null || _c === void 0 ? void 0 : _c.noiseSuppression) !== null && _d !== void 0 ? _d : true,
        joinMuted: !!((_e = groupCall === null || groupCall === void 0 ? void 0 : groupCall.pFlags) === null || _e === void 0 ? void 0 : _e.join_muted),
        devices: []
    };
}
export function createCallSettingsController(controllerOptions) {
    const lifecycle = controllerOptions.lifecycle || createAdapterLifecycle();
    const mediaDevices = controllerOptions.mediaDevices || (typeof navigator === 'undefined' ? undefined : navigator.mediaDevices);
    const eventSource = controllerOptions.eventSource;
    const { options, state, settingsAdapter } = controllerOptions;
    let disposed = false;
    let started = false;
    const syncSettings = (settings) => {
        var _a, _b, _c, _d;
        if (disposed)
            return;
        state.speakerId = ((_a = settings.callDevices) === null || _a === void 0 ? void 0 : _a.speakerId) || '';
        state.speakerVolume = normalizeCallOutputVolume(settings.callDevices?.speakerVolume);
        state.microphoneId = ((_b = settings.callDevices) === null || _b === void 0 ? void 0 : _b.microphoneId) || '';
        state.noiseSuppression = (_d = (_c = settings.callDevices) === null || _c === void 0 ? void 0 : _c.noiseSuppression) !== null && _d !== void 0 ? _d : true;
        applyCallOutputVolume(options.instance, state.speakerVolume);
    };
    if (options.mode === 'groupCall' && eventSource) {
        subscribeToRootScopeEvent('group_call_update', (call) => {
            var _a;
            if (disposed || call.id !== options.instance.id)
                return;
            state.joinMuted = !!((_a = call === null || call === void 0 ? void 0 : call.pFlags) === null || _a === void 0 ? void 0 : _a.join_muted);
        }, lifecycle, eventSource);
    }
    const persist = (kind, deviceId) => {
        const key = getDeviceSettingKey(kind);
        void settingsAdapter.setPath(['callDevices', key], deviceId).catch((error) => {
            if (!disposed)
                console.error('Failed to persist call device preference', error);
        });
    };
    const setDevice = (kind, deviceId) => {
        if (disposed)
            return;
        const normalizedDeviceId = deviceId || '';
        const key = getDeviceSettingKey(kind);
        state[key] = normalizedDeviceId;
        persist(kind, normalizedDeviceId);
        if (kind === 'speaker') {
            options.instance.setOutputDeviceId(normalizedDeviceId);
        }
        else {
            options.instance.setInputAudioDeviceId(normalizedDeviceId).catch(() => { });
        }
    };
    const clearDevice = (kind) => {
        if (disposed)
            return;
        const key = getDeviceSettingKey(kind);
        state[key] = '';
        persist(kind, '');
    };
    const refreshDevices = async() => {
        if (disposed || !(mediaDevices === null || mediaDevices === void 0 ? void 0 : mediaDevices.enumerateDevices))
            return;
        try {
            const devices = await mediaDevices.enumerateDevices();
            if (!disposed)
                state.devices = devices;
        }
        catch {
            if (!disposed)
                state.devices = [];
        }
    };
    const start = () => {
        var _a;
        if (disposed || started)
            return;
        started = true;
        applyCallOutputVolume(options.instance, state.speakerVolume);
        void refreshDevices();
        (_a = mediaDevices === null || mediaDevices === void 0 ? void 0 : mediaDevices.addEventListener) === null || _a === void 0 ? void 0 : _a.call(mediaDevices, 'devicechange', refreshDevices);
    };
    const setSpeakerVolume = (volume) => {
        if(disposed) return;
        const normalized = applyCallOutputVolume(options.instance, volume);
        state.speakerVolume = normalized;
        void settingsAdapter.setPath(['callDevices', 'speakerVolume'], normalized).catch((error) => {
            if(!disposed) console.error('Failed to persist speaker volume preference', error);
        });
    };
    const toggleNoiseSuppression = (enabled) => {
        if (disposed)
            return;
        state.noiseSuppression = enabled;
        void settingsAdapter.setPath(['callDevices', 'noiseSuppression'], enabled).catch((error) => {
            if (!disposed)
                console.error('Failed to persist noise suppression preference', error);
        });
        if (options.instance.isSharingAudio) {
            options.instance.setInputAudioDeviceId(state.microphoneId).catch(() => { });
        }
    };
    const toggleJoinMuted = async(enabled) => {
        if (disposed || options.mode !== 'groupCall' || !controllerOptions.toggleGroupCallSettings)
            return;
        state.joinMuted = enabled;
        try {
            await controllerOptions.toggleGroupCallSettings(options.instance.id, { joinMuted: enabled });
        }
        catch (error) {
            if (!disposed) {
                state.joinMuted = !enabled;
                console.error('toggleGroupCallSettings failed', error);
            }
        }
    };
    const dispose = () => {
        var _a;
        if (disposed)
            return;
        disposed = true;
        if (started)
            (_a = mediaDevices === null || mediaDevices === void 0 ? void 0 : mediaDevices.removeEventListener) === null || _a === void 0 ? void 0 : _a.call(mediaDevices, 'devicechange', refreshDevices);
        lifecycle.dispose();
    };
    return {
        start,
        refreshDevices,
        syncSettings,
        getDeviceLabel: (kind, deviceId, defaultLabel) => getDeviceLabel(kind, deviceId, state.devices, defaultLabel),
        setDevice,
        setSpeakerVolume,
        clearDevice,
        toggleNoiseSuppression,
        toggleJoinMuted,
        dispose
    };
}
