import {mountVue, type VueMountHandle} from '@/vue';
import CallSettingsPopup from '@/vue/call/CallSettingsPopup.vue';
import type {AppSettingsAdapter, AppSettingsSnapshot} from '@/vue/adapters/appSettings';
import type {RootScopeEventSource} from '@/vue/adapters/rootScope';
import type GroupCallInstance from '@lib/calls/groupCallInstance';
import type CallInstance from '@lib/calls/callInstance';
import type {
  CallSettingsMediaDevices,
  CallSettingsPopupOptions,
  CallSettingsSettings
} from '@components/call/callSettingsController';
import type {CallDevicePicker} from '@/vue/call/callDevicePicker';

function createSettingsAdapter() {
  let settings: CallSettingsSettings = {
    callDevices: {
      speakerId: 'speaker-a',
      microphoneId: 'mic-a',
      cameraId: 'camera-a',
      noiseSuppression: true
    }
  };
  const listeners = new Set<(change: {key: string, value: unknown, settings: AppSettingsSnapshot}) => void>();

  const adapter = {
    getSnapshot: () => settings as AppSettingsSnapshot,
    set: (() => Promise.resolve()) as AppSettingsAdapter['set'],
    setPath: async(path: readonly string[], value: unknown) => {
      if(path[0] !== 'callDevices') return;
      settings = {
        ...settings,
        callDevices: {
          ...settings.callDevices,
          [path[1]]: value
        }
      };
      listeners.forEach((listener) => listener({
        key: path.join('.'),
        value,
        settings: settings as AppSettingsSnapshot
      }));
    },
    subscribe: (listener: (change: {key: string, value: unknown, settings: AppSettingsSnapshot}) => void, lifecycle: {onDispose: (cleanup: () => void) => void}) => {
      listeners.add(listener);
      lifecycle.onDispose(() => listeners.delete(listener));
      return () => listeners.delete(listener);
    }
  } as unknown as AppSettingsAdapter;

  return adapter;
}

function createTrack(kind: 'audio' | 'video', stoppedTracks: {count: number}) {
  return {
    kind,
    label: kind === 'video' ? 'Front Camera' : 'Desk microphone',
    enabled: true,
    stop() {
      stoppedTracks.count += 1;
    },
    getSettings: () => kind === 'video' ? {facingMode: 'user'} : {},
    getCapabilities: () => kind === 'video' ? {facingMode: ['user']} : {},
    dispatchEvent: () => true
  } as unknown as MediaStreamTrack;
}

function createMediaHarness() {
  const stoppedTracks = {count: 0};
  const requests: MediaStreamConstraints[] = [];
  const devices = [
    {kind: 'audiooutput', deviceId: 'speaker-a', label: 'Desk speakers', groupId: 'group-a'} as MediaDeviceInfo,
    {kind: 'audioinput', deviceId: 'mic-a', label: 'Desk microphone', groupId: 'group-a'} as MediaDeviceInfo,
    {kind: 'videoinput', deviceId: 'camera-a', label: 'Front Camera', groupId: 'group-a'} as MediaDeviceInfo
  ];
  const deviceListeners = new Set<() => void>();
  const mediaDevices = {
    enumerateDevices: async() => devices,
    getSupportedConstraints: () => ({
      echoCancellation: true,
      autoGainControl: true,
      noiseSuppression: true
    }),
    getUserMedia: async(constraints: MediaStreamConstraints) => {
      requests.push(constraints);
      const tracks = [
        constraints.audio ? createTrack('audio', stoppedTracks) : undefined,
        constraints.video ? createTrack('video', stoppedTracks) : undefined
      ].filter(Boolean) as MediaStreamTrack[];
      return {
        getTracks: () => tracks,
        getAudioTracks: () => tracks.filter((track) => track.kind === 'audio'),
        getVideoTracks: () => tracks.filter((track) => track.kind === 'video')
      } as unknown as MediaStream;
    },
    addEventListener: (_type: string, listener: () => void) => deviceListeners.add(listener),
    removeEventListener: (_type: string, listener: () => void) => deviceListeners.delete(listener)
  };

  return {
    mediaDevices,
    mediaDevicesPort: mediaDevices as unknown as CallSettingsMediaDevices,
    requests,
    stoppedTracks
  };
}

function createEventSource() {
  const listeners = new Set<(call: any) => void>();
  return {
    source: {
      addEventListener: (name: string, listener: (call: any) => void) => {
        if(name === 'group_call_update') listeners.add(listener);
      },
      removeEventListener: (_name: string, listener: (call: any) => void) => listeners.delete(listener)
    } as unknown as RootScopeEventSource,
    dispatch(call: any) {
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
        connect: () => {},
        disconnect: () => {}
      } as unknown as MediaStreamAudioSourceNode;
    }

    createAnalyser() {
      return {
        frequencyBinCount: 4,
        fftSize: 0,
        smoothingTimeConstant: 0,
        connect: () => {},
        disconnect: () => {},
        getByteFrequencyData: (buffer: Uint8Array) => buffer.fill(0)
      } as unknown as AnalyserNode;
    }

    suspend() {
      return Promise.resolve();
    }
  }

  Object.defineProperty(window, 'AudioContext', {configurable: true, value: FakeAudioContext});
  Object.defineProperty(window, 'requestAnimationFrame', {
    configurable: true,
    value: () => 1
  });
  Object.defineProperty(window, 'cancelAnimationFrame', {
    configurable: true,
    value: () => {}
  });

  return () => {
    for(const [target, property, descriptor] of [
      [window, 'AudioContext', originalAudioContext],
      [window, 'requestAnimationFrame', originalRequestAnimationFrame],
      [window, 'cancelAnimationFrame', originalCancelAnimationFrame]
    ] as const) {
      if(descriptor) Object.defineProperty(target, property, descriptor);
      else delete (target as any)[property];
    }
  };
}

function createMediaElementHarness() {
  const originalSrcObject = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'srcObject');
  const values = new WeakMap<HTMLMediaElement, unknown>();

  Object.defineProperty(HTMLMediaElement.prototype, 'srcObject', {
    configurable: true,
    get() {
      return values.get(this) || null;
    },
    set(value: unknown) {
      values.set(this, value);
    }
  });

  return () => {
    if(originalSrcObject) Object.defineProperty(HTMLMediaElement.prototype, 'srcObject', originalSrcObject);
    else delete (HTMLMediaElement.prototype as any).srcObject;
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
    groupCall: {pFlags: {join_muted: true}},
    isSharingAudio: true,
    setOutputDeviceId: () => {},
    setInputAudioDeviceId: async() => {},
    hangUp: () => {}
  } as unknown as GroupCallInstance;
  const p2pInstance = {
    isSharingAudio: true,
    setOutputDeviceId: () => {},
    setInputAudioDeviceId: async() => {},
    hangUp: () => {}
  } as unknown as CallInstance;
  const toggleGroupCallSettings = async(_id: GroupCallInstance['id'], next: {joinMuted: boolean}) => {
    (groupInstance.groupCall as any).pFlags.join_muted = next.joinMuted;
    eventSource.dispatch(groupInstance.groupCall);
  };
  const groupOptions: CallSettingsPopupOptions = {
    mode: 'groupCall',
    instance: groupInstance,
    canManage: true
  };
  const p2pOptions: CallSettingsPopupOptions = {
    mode: 'p2p',
    instance: p2pInstance
  };
  const showDevicePicker: CallDevicePicker = (options) => {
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

  const mount = (options: CallSettingsPopupOptions, target: HTMLElement) => mountVue({
    component: CallSettingsPopup,
    target,
    props: {
      options,
      onClose: () => {},
      settingsAdapter,
      eventSource: eventSource.source,
      mediaDevices: media.mediaDevicesPort,
      toggleGroupCallSettings,
      showDevicePicker
    }
  });
  const groupMount: VueMountHandle = mount(groupOptions, groupHost);
  const p2pMount: VueMountHandle = mount(p2pOptions, p2pHost);
  let destroyed = false;

  const destroy = () => {
    if(destroyed) return;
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
    delete (window as any).__callSettingsVueE2E;
  };

  const driver = {
    getState() {
      return {
        requests: media.requests.length,
        stoppedTracks: media.stoppedTracks.count,
        groupJoinMuted: (groupInstance.groupCall as any).pFlags.join_muted
      };
    },
    toggleJoinMuted() {
      eventSource.dispatch({id: 42, pFlags: {join_muted: false}});
    },
    destroy
  };

  (window as any).__callSettingsVueE2E = driver;
  window.addEventListener('beforeunload', destroy, {once: true});
}
