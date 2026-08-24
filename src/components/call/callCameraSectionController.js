var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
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
    let disposed = false;
    let started = false;
    const syncSettings = (settings) => {
        var _a;
        if (disposed)
            return;
        const nextCameraId = ((_a = settings.callDevices) === null || _a === void 0 ? void 0 : _a.cameraId) || '';
        if (state.cameraId === nextCameraId)
            return;
        state.cameraId = nextCameraId;
        void startPreview();
    };
    const refreshDevices = () => __awaiter(this, void 0, void 0, function* () {
        if (disposed || !(mediaDevices === null || mediaDevices === void 0 ? void 0 : mediaDevices.enumerateDevices))
            return;
        try {
            const devices = yield mediaDevices.enumerateDevices();
            if (!disposed)
                state.devices = devices;
        }
        catch (_a) {
            if (!disposed)
                state.devices = [];
        }
    });
    const stopPreview = () => {
        acquisition === null || acquisition === void 0 ? void 0 : acquisition.dispose();
        acquisition = undefined;
        state.previewStream = undefined;
    };
    const startPreview = () => __awaiter(this, void 0, void 0, function* () {
        if (disposed)
            return;
        stopPreview();
        state.previewError = undefined;
        const current = acquisition = acquire({
            video: getConstraints(state.cameraId)
        });
        try {
            const stream = yield current.promise;
            if (!stream || disposed)
                return;
            state.previewStream = stream;
            state.previewError = undefined;
        }
        catch (error) {
            if (!disposed) {
                state.previewError = error instanceof Error ? error.message : String(error);
            }
        }
    });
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
