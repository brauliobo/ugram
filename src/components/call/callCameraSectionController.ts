import {createAdapterLifecycle, type AdapterLifecycle} from '@/vue/adapters/lifecycle';
import type {AppSettingsAdapter} from '@/vue/adapters/appSettings';
import {
  getDeviceLabel,
  type DeviceLabelSource
} from '@components/vueTabs/speakersAndCameraModel';
import type {CallSettingsSettings} from '@components/call/callSettingsController';
import applyDeviceToActiveCall from '@lib/calls/applyDeviceToActiveCall';
import acquireStream, {type StreamAcquisition} from '@lib/calls/helpers/acquireStream';
import getVideoConstraints from '@lib/calls/helpers/getVideoConstraints';

export type CallCameraSectionMediaDevices = Pick<MediaDevices, 'enumerateDevices' | 'addEventListener' | 'removeEventListener'>;

export type CallCameraSectionSettings = CallSettingsSettings;

export type CallCameraSectionState = {
  cameraId: string,
  devices: MediaDeviceInfo[],
  previewStream: MediaStream | undefined,
  previewError: string | undefined
};

export type CallCameraSectionControllerOptions = {
  state: CallCameraSectionState,
  settingsAdapter: AppSettingsAdapter,
  mediaDevices?: CallCameraSectionMediaDevices,
  lifecycle?: AdapterLifecycle,
  acquireStream?: typeof acquireStream,
  getVideoConstraints?: typeof getVideoConstraints,
  applyDeviceToActiveCall?: typeof applyDeviceToActiveCall
};

export type CallCameraSectionController = {
  start(): void,
  refreshDevices(): Promise<void>,
  startPreview(): Promise<void>,
  stopPreview(): void,
  setCamera(deviceId: string): void,
  clearCamera(): void,
  getDeviceLabel(defaultLabel: string): string,
  dispose(): void
};

export function createCallCameraSectionState(
  settings: CallCameraSectionSettings
): CallCameraSectionState {
  return {
    cameraId: settings.callDevices?.cameraId || '',
    devices: [],
    previewStream: undefined,
    previewError: undefined
  };
}

export function createCallCameraSectionController(
  controllerOptions: CallCameraSectionControllerOptions
): CallCameraSectionController {
  const lifecycle = controllerOptions.lifecycle || createAdapterLifecycle();
  const mediaDevices = controllerOptions.mediaDevices || (
    typeof navigator === 'undefined' ? undefined : navigator.mediaDevices
  );
  const acquire = controllerOptions.acquireStream || acquireStream;
  const getConstraints = controllerOptions.getVideoConstraints || getVideoConstraints;
  const applyDevice = controllerOptions.applyDeviceToActiveCall || applyDeviceToActiveCall;
  const {state, settingsAdapter} = controllerOptions;
  let acquisition: StreamAcquisition | undefined;
  let disposed = false;
  let started = false;

  settingsAdapter.subscribe(({settings}) => {
    if(disposed) return;

    const nextCameraId = settings.callDevices?.cameraId || '';
    if(state.cameraId === nextCameraId) return;
    state.cameraId = nextCameraId;
    void startPreview();
  }, lifecycle);

  const refreshDevices = async() => {
    if(disposed || !mediaDevices?.enumerateDevices) return;

    try {
      const devices = await mediaDevices.enumerateDevices();
      if(!disposed) state.devices = devices;
    } catch{
      if(!disposed) state.devices = [];
    }
  };

  const stopPreview = () => {
    acquisition?.dispose();
    acquisition = undefined;
    state.previewStream = undefined;
  };

  const startPreview = async() => {
    if(disposed) return;

    stopPreview();
    state.previewError = undefined;
    const current = acquisition = acquire({
      video: getConstraints(state.cameraId)
    });

    try {
      const stream = await current.promise;
      if(!stream || disposed) return;
      state.previewStream = stream;
      state.previewError = undefined;
    } catch(error) {
      if(!disposed) {
        state.previewError = error instanceof Error ? error.message : String(error);
      }
    }
  };

  const persistCamera = (deviceId: string) => {
    state.cameraId = deviceId || '';
    void settingsAdapter.setPath(['callDevices', 'cameraId'], state.cameraId).catch((error) => {
      if(!disposed) console.error('Failed to persist camera preference', error);
    });
  };

  const setCamera = (deviceId: string) => {
    if(disposed) return;

    persistCamera(deviceId);
    applyDevice('camera', state.cameraId);
    void startPreview();
  };

  const clearCamera = () => {
    if(disposed) return;

    persistCamera('');
    void startPreview();
  };

  const start = () => {
    if(disposed || started) return;
    started = true;
    void refreshDevices();
    mediaDevices?.addEventListener?.('devicechange', refreshDevices);
    void startPreview();
  };

  const dispose = () => {
    if(disposed) return;
    disposed = true;
    if(started) mediaDevices?.removeEventListener?.('devicechange', refreshDevices);
    lifecycle.dispose();
    stopPreview();
  };

  return {
    start,
    refreshDevices,
    startPreview,
    stopPreview,
    setCamera,
    clearCamera,
    getDeviceLabel: (defaultLabel) => getDeviceLabel(
      'videoinput',
      state.cameraId,
      state.devices as readonly DeviceLabelSource[],
      defaultLabel
    ),
    dispose
  };
}
