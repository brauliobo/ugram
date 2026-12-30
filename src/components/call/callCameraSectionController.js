import { createAdapterLifecycle } from '@/vue/adapters/lifecycle';
import { getDeviceLabel } from '@components/vueTabs/speakersAndCameraModel';
import applyDeviceToActiveCall from '@lib/calls/applyDeviceToActiveCall';
import acquireStream from '@lib/calls/helpers/acquireStream';
import getVideoConstraints from '@lib/calls/helpers/getVideoConstraints';
export function createCallCameraSectionState(settings) {
    var _a;
    return {
        cameraId: ((_a = settings.callDevices) === null || _a === void 0 ? void 0 : _a.cameraId) || '',
        devices: [],
        previewStream: undefined,
        previewError: undefined
    };
}
export function createCallCameraSectionController(controllerOptions) {
    const lifecycle = controllerOptions.lifecycle || createAdapterLifecycle();
    const mediaDevices = controllerOptions.mediaDevices || (typeof navigator === 'undefined' ? undefined : navigator.mediaDevices);
    const acquire = controllerOptions.acquireStream || acquireStream;
    const getConstraints = controllerOptions.getVideoConstraints || getVideoConstraints;
    const applyDevice = controllerOptions.applyDeviceToActiveCall || applyDeviceToActiveCall;
    const { state, settingsAdapter } = controllerOptions;
    let acquisition;
    let pendingAcquisition;
    let disposed = false;
    let started = false;
    const syncSettings = (settings) => {
        var _a;
        if(disposed)
            return;
        const nextCameraId = ((_a = settings.callDevices) === null || _a === void 0 ? void 0 : _a.cameraId) || '';
        if(state.cameraId === nextCameraId)
            return;
        state.cameraId = nextCameraId;
        void startPreview();
    };
    const refreshDevices = async() => {
        if(disposed || !(mediaDevices === null || mediaDevices === void 0 ? void 0 : mediaDevices.enumerateDevices))
            return;
        try {
            const devices = await mediaDevices.enumerateDevices();
            if(!disposed)
                state.devices = devices;
        }
        catch {
            if(!disposed)
                state.devices = [];
        }
    };
    const stopPreview = () => {
        pendingAcquisition?.dispose();
        pendingAcquisition = undefined;
        acquisition?.dispose();
        acquisition = undefined;
        state.previewStream = undefined;
    };
    const startPreview = async() => {
        if(disposed)
            return;
        pendingAcquisition?.dispose();
        const current = pendingAcquisition = acquire({
            video: getConstraints(state.cameraId)
        });
        try {
            const stream = await current.promise;
            if(disposed || pendingAcquisition !== current) {
                return;
            }
            pendingAcquisition = undefined;
            if(!stream) {
                current.dispose();
                return;
            }
            const previous = acquisition;
            acquisition = current;
            state.previewStream = stream;
            state.previewError = undefined;
            if(previous && previous !== current) {
                previous.dispose();
            }
        }
        catch(error) {
            if(disposed || pendingAcquisition !== current)
                return;
            pendingAcquisition = undefined;
            state.previewError = error instanceof Error ? error.message : String(error);
        }
    };
    const persistCamera = (deviceId) => {
        state.cameraId = deviceId || '';
        void settingsAdapter.setPath(['callDevices', 'cameraId'], state.cameraId).catch((error) => {
            if (!disposed)
                console.error('Failed to persist camera preference', error);
        });
    };
    const setCamera = (deviceId) => {
        if (disposed)
            return;
        persistCamera(deviceId);
        applyDevice('camera', state.cameraId);
        void startPreview();
    };
    const clearCamera = () => {
        if (disposed)
            return;
        persistCamera('');
        void startPreview();
    };
    const start = () => {
        var _a;
        if (disposed || started)
            return;
        started = true;
        void refreshDevices();
        (_a = mediaDevices === null || mediaDevices === void 0 ? void 0 : mediaDevices.addEventListener) === null || _a === void 0 ? void 0 : _a.call(mediaDevices, 'devicechange', refreshDevices);
        void startPreview();
    };
    const dispose = () => {
        var _a;
        if (disposed)
            return;
        disposed = true;
        if (started)
            (_a = mediaDevices === null || mediaDevices === void 0 ? void 0 : mediaDevices.removeEventListener) === null || _a === void 0 ? void 0 : _a.call(mediaDevices, 'devicechange', refreshDevices);
        lifecycle.dispose();
        stopPreview();
    };
    return {
        start,
        refreshDevices,
        syncSettings,
        startPreview,
        stopPreview,
        setCamera,
        clearCamera,
        getDeviceLabel: (defaultLabel) => getDeviceLabel('videoinput', state.cameraId, state.devices, defaultLabel),
        dispose
    };
}
