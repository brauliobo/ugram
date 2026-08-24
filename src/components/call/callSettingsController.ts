import type {GroupCall} from '@layer';
import type CallInstance from '@lib/calls/callInstance';
import type GroupCallInstance from '@lib/calls/groupCallInstance';
import {createAdapterLifecycle, type AdapterLifecycle} from '@/vue/adapters/lifecycle';
import type {AppSettingsAdapter} from '@/vue/adapters/appSettings';
import {
  subscribeToRootScopeEvent,
  type RootScopeEventSource
} from '@/vue/adapters/rootScope';
import {
  getDeviceLabel,
  getDeviceSettingKey,
  type SpeakersCameraDeviceKind
} from '@components/vueTabs/speakersAndCameraModel';

export type CallSettingsPopupOptions = {
  mode: 'groupCall',
  instance: GroupCallInstance,
  canManage: boolean
} | {
  mode: 'p2p',
  instance: CallInstance
};

export type CallSettingsSettings = {
  callDevices?: Partial<{
    speakerId: string,
    microphoneId: string,
    cameraId: string,
    noiseSuppression: boolean
  }>
};

export type CallSettingsMediaDevices = Pick<MediaDevices, 'enumerateDevices' | 'addEventListener' | 'removeEventListener'>;

export type ToggleGroupCallSettings = (
  id: GroupCallInstance['id'],
  settings: {joinMuted: boolean}
) => Promise<void> | void;

export type CallSettingsState = {
  speakerId: string,
  microphoneId: string,
  noiseSuppression: boolean,
  joinMuted: boolean,
  devices: MediaDeviceInfo[]
};

export type CallSettingsControllerOptions = {
  options: CallSettingsPopupOptions,
  state: CallSettingsState,
  settingsAdapter: AppSettingsAdapter,
  eventSource?: RootScopeEventSource,
  mediaDevices?: CallSettingsMediaDevices,
  lifecycle?: AdapterLifecycle,
  toggleGroupCallSettings?: ToggleGroupCallSettings
};

export type CallSettingsController = {
  start(): void,
  refreshDevices(): Promise<void>,
  getDeviceLabel(kind: MediaDeviceKind, deviceId: string, defaultLabel: string): string,
  setDevice(kind: Exclude<SpeakersCameraDeviceKind, 'camera'>, deviceId: string): void,
  clearDevice(kind: Exclude<SpeakersCameraDeviceKind, 'camera'>): void,
  toggleNoiseSuppression(enabled: boolean): void,
  toggleJoinMuted(enabled: boolean): Promise<void>,
  dispose(): void
};

export function createCallSettingsState(
  options: CallSettingsPopupOptions,
  settings: CallSettingsSettings
): CallSettingsState {
  const groupCall = options.mode === 'groupCall' ? options.instance.groupCall as GroupCall.groupCall : undefined;

  return {
    speakerId: settings.callDevices?.speakerId || '',
    microphoneId: settings.callDevices?.microphoneId || '',
    noiseSuppression: settings.callDevices?.noiseSuppression ?? true,
    joinMuted: !!groupCall?.pFlags?.join_muted,
    devices: []
  };
}

export function createCallSettingsController(
  controllerOptions: CallSettingsControllerOptions
): CallSettingsController {
  const lifecycle = controllerOptions.lifecycle || createAdapterLifecycle();
  const mediaDevices = controllerOptions.mediaDevices || (
    typeof navigator === 'undefined' ? undefined : navigator.mediaDevices
  );
  const eventSource = controllerOptions.eventSource;
  const {options, state, settingsAdapter} = controllerOptions;
  let disposed = false;
  let started = false;

  const syncSettings = (settings: CallSettingsSettings) => {
    if(disposed) return;

    state.speakerId = settings.callDevices?.speakerId || '';
    state.microphoneId = settings.callDevices?.microphoneId || '';
    state.noiseSuppression = settings.callDevices?.noiseSuppression ?? true;
  };

  settingsAdapter.subscribe(({settings}) => syncSettings(settings), lifecycle);

  if(options.mode === 'groupCall' && eventSource) {
    subscribeToRootScopeEvent('group_call_update', (call) => {
      if(disposed || call.id !== options.instance.id) return;
      state.joinMuted = !!(call as GroupCall.groupCall)?.pFlags?.join_muted;
    }, lifecycle, eventSource);
  }

  const persist = (kind: Exclude<SpeakersCameraDeviceKind, 'camera'>, deviceId: string) => {
    const key = getDeviceSettingKey(kind) as 'speakerId' | 'microphoneId';
    void settingsAdapter.setPath(['callDevices', key], deviceId).catch((error) => {
      if(!disposed) console.error('Failed to persist call device preference', error);
    });
  };

  const setDevice = (kind: Exclude<SpeakersCameraDeviceKind, 'camera'>, deviceId: string) => {
    if(disposed) return;

    const normalizedDeviceId = deviceId || '';
    const key = getDeviceSettingKey(kind) as 'speakerId' | 'microphoneId';
    state[key] = normalizedDeviceId;
    persist(kind, normalizedDeviceId);

    if(kind === 'speaker') {
      options.instance.setOutputDeviceId(normalizedDeviceId);
    } else {
      options.instance.setInputAudioDeviceId(normalizedDeviceId).catch(() => {});
    }
  };

  const clearDevice = (kind: Exclude<SpeakersCameraDeviceKind, 'camera'>) => {
    if(disposed) return;

    const key = getDeviceSettingKey(kind) as 'speakerId' | 'microphoneId';
    state[key] = '';
    persist(kind, '');
  };

  const refreshDevices = async() => {
    if(disposed || !mediaDevices?.enumerateDevices) return;

    try {
      const devices = await mediaDevices.enumerateDevices();
      if(!disposed) state.devices = devices;
    } catch{
      if(!disposed) state.devices = [];
    }
  };

  const start = () => {
    if(disposed || started) return;
    started = true;
    void refreshDevices();
    mediaDevices?.addEventListener?.('devicechange', refreshDevices);
  };

  const toggleNoiseSuppression = (enabled: boolean) => {
    if(disposed) return;

    state.noiseSuppression = enabled;
    void settingsAdapter.setPath(['callDevices', 'noiseSuppression'], enabled).catch((error) => {
      if(!disposed) console.error('Failed to persist noise suppression preference', error);
    });
    if(options.instance.isSharingAudio) {
      options.instance.setInputAudioDeviceId(state.microphoneId).catch(() => {});
    }
  };

  const toggleJoinMuted = async(enabled: boolean) => {
    if(disposed || options.mode !== 'groupCall' || !controllerOptions.toggleGroupCallSettings) return;

    state.joinMuted = enabled;
    try {
      await controllerOptions.toggleGroupCallSettings(options.instance.id, {joinMuted: enabled});
    } catch(error) {
      if(!disposed) {
        state.joinMuted = !enabled;
        console.error('toggleGroupCallSettings failed', error);
      }
    }
  };

  const dispose = () => {
    if(disposed) return;
    disposed = true;
    if(started) mediaDevices?.removeEventListener?.('devicechange', refreshDevices);
    lifecycle.dispose();
  };

  return {
    start,
    refreshDevices,
    getDeviceLabel: (kind, deviceId, defaultLabel) => getDeviceLabel(
      kind,
      deviceId,
      state.devices,
      defaultLabel
    ),
    setDevice,
    clearDevice,
    toggleNoiseSuppression,
    toggleJoinMuted,
    dispose
  };
}
