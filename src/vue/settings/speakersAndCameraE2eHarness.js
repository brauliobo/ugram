import {mountVue} from '@/vue';
import {createI18nAdapter} from '@/vue/adapters';
import SpeakersAndCameraTab from '@components/vueTabs/SpeakersAndCameraTab.vue';

function createSettingsAdapter() {
  let settings = {
    callDevices: {
      cameraId: 'camera-a',
      microphoneId: 'mic-a',
      speakerId: 'speaker-a'
    }
  };
  const listeners = new Set();
  return {
    adapter: {
      getSnapshot: () => settings,
      setPath: async(path, value) => {
        settings = {
          ...settings,
          callDevices: {
            ...settings.callDevices,
            [path[1]]: value
          }
        };
        listeners.forEach((listener) => listener({
          key: path.join('.'),
          settings,
          value
        }));
      },
      subscribe: (listener, lifecycle) => {
        listeners.add(listener);
        lifecycle.onDispose(() => listeners.delete(listener));
        return () => listeners.delete(listener);
      }
    },
    getSettings: () => settings
  };
}

function createTrack(kind, stopped) {
  return {
    dispatchEvent: () => true,
    enabled: true,
    getCapabilities: () => kind === 'video' ? {facingMode: ['user']} : {},
    getSettings: () => kind === 'video' ? {facingMode: 'user'} : {},
    kind,
    stop: () => stopped.count += 1
  };
}

function createMediaHarness() {
  const deviceListeners = new Set();
  const microphoneStops = {count: 0};
  const devices = [
    {deviceId: 'speaker-a', groupId: 'desk', kind: 'audiooutput', label: 'Desk speakers'},
    {deviceId: 'speaker-b', groupId: 'display', kind: 'audiooutput', label: 'Display speakers'},
    {deviceId: 'mic-a', groupId: 'desk', kind: 'audioinput', label: 'Desk microphone'},
    {deviceId: 'mic-b', groupId: 'usb', kind: 'audioinput', label: 'USB microphone'},
    {deviceId: 'camera-a', groupId: 'desk', kind: 'videoinput', label: 'Front camera'},
    {deviceId: 'camera-b', groupId: 'usb', kind: 'videoinput', label: 'Document camera'}
  ];
  const mediaDevices = {
    addEventListener: (_name, listener) => deviceListeners.add(listener),
    enumerateDevices: async() => devices.map((device) => ({...device})),
    getSupportedConstraints: () => ({
      autoGainControl: true,
      echoCancellation: true,
      noiseSuppression: true
    }),
    getUserMedia: async() => {
      const track = createTrack('audio', microphoneStops);
      return {
        getAudioTracks: () => [track],
        getTracks: () => [track],
        getVideoTracks: () => []
      };
    },
    removeEventListener: (_name, listener) => deviceListeners.delete(listener)
  };
  return {
    deviceListeners,
    devices,
    mediaDevices,
    microphoneStops
  };
}

function installAudioContextHarness() {
  const originalAudioContext = Object.getOwnPropertyDescriptor(window, 'AudioContext');
  const originalRequestAnimationFrame = Object.getOwnPropertyDescriptor(window, 'requestAnimationFrame');
  const originalCancelAnimationFrame = Object.getOwnPropertyDescriptor(window, 'cancelAnimationFrame');
  class FakeAudioContext {
    createAnalyser() {
      return {
        disconnect: () => {},
        fftSize: 0,
        frequencyBinCount: 4,
        getByteFrequencyData: (buffer) => buffer.fill(48),
        smoothingTimeConstant: 0
      };
    }
    createMediaStreamSource() {
      return {connect: () => {}, disconnect: () => {}};
    }
    suspend() {
      return Promise.resolve();
    }
  }
  Object.defineProperty(window, 'AudioContext', {configurable: true, value: FakeAudioContext});
  Object.defineProperty(window, 'requestAnimationFrame', {configurable: true, value: () => 1});
  Object.defineProperty(window, 'cancelAnimationFrame', {configurable: true, value: () => {}});
  return () => {
    for(const [target, property, descriptor] of [
      [window, 'AudioContext', originalAudioContext],
      [window, 'requestAnimationFrame', originalRequestAnimationFrame],
      [window, 'cancelAnimationFrame', originalCancelAnimationFrame]
    ]) {
      if(descriptor) Object.defineProperty(target, property, descriptor);
      else delete target[property];
    }
  };
}

function installMediaElementHarness() {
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
    if(originalSrcObject) Object.defineProperty(HTMLMediaElement.prototype, 'srcObject', originalSrcObject);
    else delete HTMLMediaElement.prototype.srcObject;
  };
}

export function mountSpeakersAndCameraE2E(options = {}) {
  const originalMediaDevices = Object.getOwnPropertyDescriptor(navigator, 'mediaDevices');
  const restoreAudioContext = installAudioContextHarness();
  const restoreMediaElement = installMediaElementHarness();
  const media = createMediaHarness();
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: media.mediaDevices
  });
  const settings = createSettingsAdapter();
  const defaultI18nAdapter = createI18nAdapter();
  const i18nAdapter = {
    ...defaultI18nAdapter,
    getSnapshot: () => ({
      ...defaultI18nAdapter.getSnapshot(),
      isRTL: Boolean(options.rtl)
    })
  };
  const activeDeviceChanges = [];
  const authorizationChanges = [];
  const cameraRequests = [];
  const cameraDisposals = [];
  let rejectNextCamera = false;
  const accountManager = {
    changeAuthorizationSettings: async(hash, next) => {
      authorizationChanges.push({hash, next});
    },
    getAuthorizations: async() => ({
      authorizations: [{hash: 'current-session', pFlags: {current: true}}]
    })
  };
  const acquireStream = (constraints) => {
    cameraRequests.push(constraints);
    const disposal = {disposed: false};
    cameraDisposals.push(disposal);
    const promise = rejectNextCamera ?
      Promise.reject(new Error('Camera permission denied')) :
      Promise.resolve({
        getTracks: () => [createTrack('video', {count: 0})],
        getVideoTracks: () => [createTrack('video', {count: 0})]
      });
    rejectNextCamera = false;
    return {
      dispose: () => disposal.disposed = true,
      promise
    };
  };
  const host = document.createElement('div');
  host.id = 'speakers-camera-e2e-host';
  host.dataset.vueMountOwner = 'speakers-camera-e2e';
  document.body.append(host);
  const mountHandle = mountVue({
    component: SpeakersAndCameraTab,
    props: {
      accountManager,
      acquireStream,
      applyDeviceToActiveCall: (kind, deviceId) => activeDeviceChanges.push({deviceId, kind}),
      getVideoConstraints: (deviceId) => ({deviceId: {exact: deviceId}}),
      i18nAdapter,
      mediaDevices: media.mediaDevices,
      settingsAdapter: settings.adapter
    },
    target: host
  });
  const driver = {
    denyNextCamera() {
      rejectNextCamera = true;
    },
    dispatchDeviceChange() {
      media.deviceListeners.forEach((listener) => listener());
    },
    getState() {
      return {
        activeDeviceChanges,
        authorizationChanges,
        cameraDisposals,
        cameraRequests,
        deviceListeners: media.deviceListeners.size,
        microphoneStops: media.microphoneStops.count,
        settings: settings.getSettings()
      };
    },
    removeDevice(deviceId) {
      const index = media.devices.findIndex((device) => device.deviceId === deviceId);
      if(index !== -1) media.devices.splice(index, 1);
    },
    destroy() {
      mountHandle.unmount();
      host.remove();
      window.__speakersAndCameraVueE2ECleanup = {
        cameraDisposals: cameraDisposals.filter((entry) => entry.disposed).length,
        deviceListeners: media.deviceListeners.size,
        microphoneStops: media.microphoneStops.count
      };
      restoreAudioContext();
      restoreMediaElement();
      if(originalMediaDevices) Object.defineProperty(navigator, 'mediaDevices', originalMediaDevices);
      else delete navigator.mediaDevices;
      delete window.__speakersAndCameraVueE2E;
    }
  };
  window.__speakersAndCameraVueE2E = driver;
  window.addEventListener('beforeunload', driver.destroy, {once: true});
}
