import {vi} from 'vitest';
import {createSpeakersCameraController} from '@components/vueTabs/speakersAndCameraController';
import {createSpeakersCameraState} from '@components/vueTabs/speakersAndCameraModel';
import {mockBackend} from '@/tests/helpers/mockBackend';

function createSettingsAdapter(initial) {
  let settings = structuredClone(initial);
  return {
    getSnapshot: () => settings,
    setPath: vi.fn(async(path, value) => {
      settings = {
        ...settings,
        callDevices: {
          ...settings.callDevices,
          [path[1]]: value
        }
      };
    })
  };
}

function createMediaDevices(devices) {
  const listeners = new Set();
  return {
    addEventListener: vi.fn((_name, listener) => listeners.add(listener)),
    dispatchDeviceChange: async() => {
      await Promise.all([...listeners].map((listener) => listener()));
    },
    enumerateDevices: vi.fn(async() => devices),
    removeEventListener: vi.fn((_name, listener) => listeners.delete(listener))
  };
}

function createCameraAcquirer() {
  const disposals = [];
  const requests = [];
  const acquire = vi.fn((constraints) => {
    requests.push(constraints);
    const stream = {
      getVideoTracks: () => [{getSettings: () => ({facingMode: 'user'})}]
    };
    const dispose = vi.fn();
    disposals.push(dispose);
    return {dispose, promise: Promise.resolve(stream)};
  });
  return {acquire, disposals, requests};
}

function createAuthorization(overrides = {}) {
  return {
    hash: 'current-session',
    pFlags: {current: true},
    ...overrides
  };
}

describe('speakers and camera controller', () => {
  it('enumerates, tests, selects, persists, and cleans up desktop call devices', async() => {
    const settingsAdapter = createSettingsAdapter({
      callDevices: {
        cameraId: 'camera-a',
        microphoneId: 'mic-a',
        speakerId: 'speaker-a'
      }
    });
    const mediaDevices = createMediaDevices([
      {deviceId: 'speaker-a', kind: 'audiooutput', label: 'Desk speakers'},
      {deviceId: 'mic-a', kind: 'audioinput', label: 'Desk microphone'},
      {deviceId: 'camera-a', kind: 'videoinput', label: 'Front camera'}
    ]);
    const camera = createCameraAcquirer();
    const applyDevice = vi.fn();
    mockBackend({
      account: {
        changeAuthorizationSettings: vi.fn(async() => {}),
        getAuthorizations: vi.fn(async() => ({authorizations: [createAuthorization()]}))
      }
    });
    const state = createSpeakersCameraState(settingsAdapter.getSnapshot());
    const controller = createSpeakersCameraController({
      acquireStream: camera.acquire,
      applyDeviceToActiveCall: applyDevice,
      getVideoConstraints: (deviceId) => ({deviceId}),
      mediaDevices,
      settingsAdapter,
      state
    });

    await controller.start();

    expect(state.devicesLoading).toBe(false);
    expect(state.previewLoading).toBe(false);
    expect(state.previewStream).toBeDefined();
    expect(state.currentAuthorization?.hash).toBe('current-session');
    expect(controller.getDeviceLabel('microphone', 'mic-a', 'Default')).toBe('Desk microphone');
    expect(camera.requests).toEqual([{video: {deviceId: 'camera-a'}}]);
    expect(mediaDevices.addEventListener).toHaveBeenCalledWith('devicechange', expect.any(Function));

    await controller.setDevice('microphone', 'mic-b');
    expect(state.microphoneId).toBe('mic-b');
    expect(applyDevice).toHaveBeenCalledWith('microphone', 'mic-b');
    expect(settingsAdapter.setPath).toHaveBeenCalledWith(['callDevices', 'microphoneId'], 'mic-b');

    await controller.setDevice('camera', 'camera-b');
    await Promise.resolve();
    expect(camera.disposals[0]).toHaveBeenCalledOnce();
    expect(camera.requests.at(-1)).toEqual({video: {deviceId: 'camera-b'}});

    controller.dispose();
    expect(camera.disposals.at(-1)).toHaveBeenCalledOnce();
    expect(mediaDevices.removeEventListener).toHaveBeenCalledWith('devicechange', expect.any(Function));
  });

  it('falls back stale picker selections to the default without hiding valid devices', async() => {
    const settingsAdapter = createSettingsAdapter({
      callDevices: {speakerId: 'unplugged-speaker'}
    });
    const mediaDevices = createMediaDevices([
      {deviceId: 'speaker-b', kind: 'audiooutput', label: 'Display speakers'}
    ]);
    const camera = createCameraAcquirer();
    const state = createSpeakersCameraState(settingsAdapter.getSnapshot());
    mockBackend({
      account: {
        changeAuthorizationSettings: vi.fn(),
        getAuthorizations: vi.fn(async() => ({authorizations: []}))
      }
    });
    const controller = createSpeakersCameraController({
      acquireStream: camera.acquire,
      applyDeviceToActiveCall: vi.fn(),
      mediaDevices,
      settingsAdapter,
      state
    });

    await controller.start();
    controller.openPicker('speaker');
    await vi.waitFor(() => expect(state.speakerId).toBe(''));

    expect(state.pickerKind).toBe('speaker');
    expect(controller.devicesFor('speaker')).toEqual([
      {deviceId: 'speaker-b', kind: 'audiooutput', label: 'Display speakers'}
    ]);
    expect(settingsAdapter.setPath).toHaveBeenCalledWith(['callDevices', 'speakerId'], '');
    controller.selectPickerDevice('speaker-b');
    await vi.waitFor(() => expect(state.speakerId).toBe('speaker-b'));
    expect(state.pickerKind).toBeUndefined();
    controller.dispose();
  });

  it('reconciles a selected device removed while its picker remains open', async() => {
    const devices = [
      {deviceId: 'speaker-a', kind: 'audiooutput', label: 'Desk speakers'}
    ];
    const settingsAdapter = createSettingsAdapter({
      callDevices: {speakerId: 'speaker-a'}
    });
    const mediaDevices = createMediaDevices(devices);
    const state = createSpeakersCameraState(settingsAdapter.getSnapshot());
    mockBackend({
      account: {
        changeAuthorizationSettings: vi.fn(),
        getAuthorizations: vi.fn(async() => ({authorizations: []}))
      }
    });
    const controller = createSpeakersCameraController({
      acquireStream: createCameraAcquirer().acquire,
      mediaDevices,
      settingsAdapter,
      state
    });

    await controller.start();
    controller.openPicker('speaker');
    devices.splice(0, 1);
    await mediaDevices.dispatchDeviceChange();

    expect(state.devicesLoading).toBe(false);
    expect(state.pickerKind).toBe('speaker');
    expect(state.speakerId).toBe('');
    expect(settingsAdapter.setPath).toHaveBeenCalledWith(['callDevices', 'speakerId'], '');
    controller.dispose();
  });

  it('surfaces enumeration, permission, and authorization failures and permits retries', async() => {
    const settingsAdapter = createSettingsAdapter({callDevices: {}});
    const mediaDevices = createMediaDevices([]);
    mediaDevices.enumerateDevices.mockRejectedValueOnce(new Error('device enumeration denied'));
    const dispose = vi.fn();
    const acquire = vi.fn()
      .mockReturnValueOnce({dispose, promise: Promise.reject(new Error('camera permission denied'))})
      .mockReturnValue({dispose: vi.fn(), promise: Promise.resolve({getVideoTracks: () => []})});
    mockBackend({
      account: {
        changeAuthorizationSettings: vi.fn(),
        getAuthorizations: vi.fn()
          .mockRejectedValueOnce(new Error('authorization unavailable'))
          .mockResolvedValue({authorizations: [createAuthorization()]})
      }
    });
    const state = createSpeakersCameraState(settingsAdapter.getSnapshot());
    const controller = createSpeakersCameraController({
      acquireStream: acquire,
      mediaDevices,
      settingsAdapter,
      state
    });

    await controller.start();
    expect(state.devicesError).toBe('device enumeration denied');
    expect(state.previewError).toBe('camera permission denied');
    expect(state.authError).toBe('authorization unavailable');

    await controller.refreshDevices();
    await controller.startCameraPreview();
    await controller.loadAuthorization();
    expect(state.devicesError).toBeUndefined();
    expect(state.previewError).toBeUndefined();
    expect(state.authError).toBeUndefined();
    controller.dispose();
  });

  it('rolls back an optimistic accept-calls change when persistence fails', async() => {
    const settingsAdapter = createSettingsAdapter({callDevices: {}});
    const authorization = createAuthorization();
    const changeAuthorizationSettings = vi.fn(async() => {
      throw new Error('offline');
    });
    mockBackend({
      account: {
        changeAuthorizationSettings,
        getAuthorizations: vi.fn(async() => ({authorizations: [authorization]}))
      }
    });
    const camera = createCameraAcquirer();
    const state = createSpeakersCameraState(settingsAdapter.getSnapshot());
    const controller = createSpeakersCameraController({
      acquireStream: camera.acquire,
      mediaDevices: createMediaDevices([]),
      settingsAdapter,
      state
    });

    await controller.start();
    await controller.toggleAcceptCalls(false);

    expect(changeAuthorizationSettings).toHaveBeenCalledWith('current-session', {
      callRequestsDisabled: true
    });
    expect(state.acceptCalls).toBe(true);
    expect(state.authError).toBe('offline');
    expect(state.acceptCallsSaving).toBe(false);
    controller.dispose();
  });
});
