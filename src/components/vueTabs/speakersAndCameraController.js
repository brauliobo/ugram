import acquireStream from '@lib/calls/helpers/acquireStream';
import getVideoConstraints from '@lib/calls/helpers/getVideoConstraints';
import {
  getDeviceLabel,
  getDeviceSettingKey,
  readAcceptCalls,
  updateAuthorizationAcceptCalls
} from '@components/vueTabs/speakersAndCameraModel';
import backend from '@backend';

const MEDIA_KIND_BY_DEVICE = {
  camera: 'videoinput',
  microphone: 'audioinput',
  speaker: 'audiooutput'
};

function errorMessage(error) {
  return error instanceof Error ? error.message : String(error);
}

export function createSpeakersCameraController(options) {
  const mediaDevices = options.mediaDevices || (typeof navigator === 'undefined' ? undefined : navigator.mediaDevices);
  const acquire = options.acquireStream || acquireStream;
  const getConstraints = options.getVideoConstraints || getVideoConstraints;
  const applyDevice = options.applyDeviceToActiveCall || (() => {});
  const {settingsAdapter, state} = options;
  let cameraAcquisition;
  let disposed = false;
  let started = false;
  let devicesLoaded = false;
  let refreshGeneration = 0;

  function syncSettings(settings) {
    if(disposed) return;
    const callDevices = settings.callDevices || {};
    const cameraChanged = state.cameraId !== (callDevices.cameraId || '');
    state.speakerId = callDevices.speakerId || '';
    state.microphoneId = callDevices.microphoneId || '';
    state.cameraId = callDevices.cameraId || '';
    if(cameraChanged && started) void startCameraPreview();
  }

  async function persistDevice(kind, deviceId) {
    const key = getDeviceSettingKey(kind);
    state[key] = deviceId;
    state.deviceSaveError = undefined;
    applyDevice(kind, deviceId);
    if(kind === 'camera') void startCameraPreview();
    try {
      await settingsAdapter.setPath(['callDevices', key], deviceId);
    } catch(error) {
      if(!disposed) state.deviceSaveError = errorMessage(error);
    }
  }

  async function refreshDevices() {
    const generation = ++refreshGeneration;
    let shouldReconcilePicker = false;
    if(!devicesLoaded) {
      state.devicesLoading = true;
    }
    state.devicesError = undefined;
    if(!mediaDevices?.enumerateDevices) {
      state.devices = [];
      state.devicesLoading = false;
      state.devicesError = 'Media devices are unavailable';
      return;
    }
    try {
      const devices = await mediaDevices.enumerateDevices();
      if(disposed || generation !== refreshGeneration) return;
      devicesLoaded = true;
      state.devices = devices;
      shouldReconcilePicker = Boolean(state.pickerKind);
    } catch(error) {
      if(disposed || generation !== refreshGeneration) return;
      if(!devicesLoaded) state.devices = [];
      state.devicesError = errorMessage(error);
    } finally {
      if(!disposed && generation === refreshGeneration) state.devicesLoading = false;
    }
    if(shouldReconcilePicker && !disposed && generation === refreshGeneration) {
      await reconcilePickerSelection(state.pickerKind);
    }
  }

  function stopCameraPreview() {
    cameraAcquisition?.dispose();
    cameraAcquisition = undefined;
    state.previewStream = undefined;
    state.previewLoading = false;
  }

  async function startCameraPreview() {
    if(disposed) return;
    stopCameraPreview();
    state.previewError = undefined;
    state.previewLoading = true;
    const current = cameraAcquisition = acquire({
      video: getConstraints(state.cameraId)
    });
    try {
      const stream = await current.promise;
      if(disposed || current !== cameraAcquisition || !stream) return;
      state.previewStream = stream;
    } catch(error) {
      if(!disposed && current === cameraAcquisition) state.previewError = errorMessage(error);
    } finally {
      if(!disposed && current === cameraAcquisition) state.previewLoading = false;
    }
  }

  async function loadAuthorization() {
    state.authLoading = true;
    state.authError = undefined;
    try {
      const result = await backend.account.getAuthorizations();
      if(disposed) return;
      state.currentAuthorization = result.authorizations.find((authorization) => backend.model.auth.isCurrentAuthorization(authorization));
      state.acceptCalls = readAcceptCalls(state.currentAuthorization);
    } catch(error) {
      if(!disposed) state.authError = errorMessage(error);
    } finally {
      if(!disposed) state.authLoading = false;
    }
  }

  async function toggleAcceptCalls(acceptCalls) {
    const authorization = state.currentAuthorization;
    if(disposed || !authorization || state.acceptCallsSaving) return;
    const previous = authorization;
    state.acceptCalls = acceptCalls;
    state.acceptCallsSaving = true;
    state.authError = undefined;
    state.currentAuthorization = updateAuthorizationAcceptCalls(authorization, acceptCalls);
    try {
      await backend.account.changeAuthorizationSettings(authorization.hash, {
        callRequestsDisabled: !acceptCalls
      });
    } catch(error) {
      if(disposed) return;
      state.currentAuthorization = previous;
      state.acceptCalls = readAcceptCalls(previous);
      state.authError = errorMessage(error);
    } finally {
      if(!disposed) state.acceptCallsSaving = false;
    }
  }

  function devicesFor(kind) {
    const mediaKind = MEDIA_KIND_BY_DEVICE[kind];
    return state.devices.filter((device) => {
      return device.kind === mediaKind && device.deviceId && device.deviceId !== 'default';
    });
  }

  async function reconcilePickerSelection(kind) {
    const key = getDeviceSettingKey(kind);
    const currentId = state[key];
    if(!currentId || state.devicesLoading) return;
    if(devicesFor(kind).some((device) => device.deviceId === currentId)) return;
    await persistDevice(kind, '');
  }

  function openPicker(kind) {
    state.pickerKind = kind;
    void reconcilePickerSelection(kind);
  }

  function closePicker() {
    state.pickerKind = undefined;
  }

  function selectPickerDevice(deviceId) {
    const kind = state.pickerKind;
    if(!kind) return;
    closePicker();
    void persistDevice(kind, deviceId || '');
  }

  async function start() {
    if(disposed || started) return;
    started = true;
    mediaDevices?.addEventListener?.('devicechange', refreshDevices);
    await Promise.allSettled([
      refreshDevices(),
      startCameraPreview(),
      loadAuthorization()
    ]);
  }

  function dispose() {
    if(disposed) return;
    disposed = true;
    refreshGeneration += 1;
    if(started) mediaDevices?.removeEventListener?.('devicechange', refreshDevices);
    stopCameraPreview();
  }

  return {
    closePicker,
    devicesFor,
    dispose,
    getDeviceLabel: (kind, deviceId, defaultLabel) => {
      return getDeviceLabel(MEDIA_KIND_BY_DEVICE[kind], deviceId, state.devices, defaultLabel);
    },
    loadAuthorization,
    openPicker,
    refreshDevices,
    selectPickerDevice,
    setDevice: persistDevice,
    start,
    startCameraPreview,
    stopCameraPreview,
    syncSettings,
    toggleAcceptCalls
  };
}
