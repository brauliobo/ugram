import {afterEach, describe, expect, it, vi} from 'vitest';
import type {AppSettingsAdapter, RootScopeEventSource} from '@/vue/adapters';
import type {CallSettingsSettings} from '@components/call/callSettingsController';
import type CallInstance from '@lib/calls/callInstance';
import type GroupCallInstance from '@lib/calls/groupCallInstance';
import {
  createCallSettingsController,
  createCallSettingsState,
  type CallSettingsPopupOptions,
  type CallSettingsState
} from '@components/call/callSettingsController';

function createSettingsAdapter(initial: CallSettingsSettings) {
  let settings = structuredClone(initial);
  const listeners = new Set<(change: {settings: any}) => void>();

  const adapter = {
    getSnapshot: () => settings,
    set: vi.fn(),
    setPath: async(path: readonly string[], value: unknown) => {
      if(path[0] === 'callDevices') {
        settings = {
          ...settings,
          callDevices: {
            ...settings.callDevices,
            [path[1]]: value
          }
        };
      }

      listeners.forEach((listener) => listener({settings}));
    },
    subscribe: (listener: (change: {settings: any}) => void, lifecycle: {onDispose: (cleanup: () => void) => void}) => {
      listeners.add(listener);
      lifecycle.onDispose(() => listeners.delete(listener));
      return () => listeners.delete(listener);
    }
  } as unknown as AppSettingsAdapter;

  return {adapter, getSettings: () => settings};
}

function createMediaDevices(devices: MediaDeviceInfo[]) {
  const listeners = new Set<() => void>();
  const mediaDevices = {
    enumerateDevices: vi.fn(async() => devices),
    addEventListener: vi.fn((_type: string, listener: () => void) => listeners.add(listener)),
    removeEventListener: vi.fn((_type: string, listener: () => void) => listeners.delete(listener)),
    dispatchDeviceChange: () => listeners.forEach((listener) => listener())
  };

  return mediaDevices;
}

function createEventSource() {
  let groupCallUpdate: ((call: any) => void) | undefined;
  const eventSource = {
    addEventListener: vi.fn((name: string, listener: (call: any) => void) => {
      if(name === 'group_call_update') groupCallUpdate = listener;
    }),
    removeEventListener: vi.fn(() => {
      groupCallUpdate = undefined;
    }),
    dispatchGroupCallUpdate: (call: any) => groupCallUpdate?.(call)
  };

  return eventSource;
}

function createGroupCallOptions(joinMuted = false): CallSettingsPopupOptions {
  const instance = {
    id: 42,
    chatId: 100,
    groupCall: {pFlags: {join_muted: joinMuted}},
    isSharingAudio: true,
    setOutputDeviceId: vi.fn(),
    setInputAudioDeviceId: vi.fn(async() => {}),
    hangUp: vi.fn()
  } as unknown as GroupCallInstance;

  return {mode: 'groupCall', instance, canManage: true};
}

function createP2pOptions(): CallSettingsPopupOptions {
  const instance = {
    isSharingAudio: false,
    setOutputDeviceId: vi.fn(),
    setInputAudioDeviceId: vi.fn(async() => {}),
    hangUp: vi.fn()
  } as unknown as CallInstance;

  return {mode: 'p2p', instance};
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('call settings controller', () => {
  it('keeps group-only join-muted state synchronized with devices and updates', async() => {
    const options = createGroupCallOptions();
    const {adapter} = createSettingsAdapter({
      callDevices: {
        speakerId: 'speaker-a',
        microphoneId: 'mic-a',
        cameraId: '',
        noiseSuppression: true
      }
    });
    const devices = createMediaDevices([
      {kind: 'audiooutput', deviceId: 'speaker-a', label: 'Desk speakers'} as MediaDeviceInfo,
      {kind: 'audioinput', deviceId: 'mic-a', label: 'Desk microphone'} as MediaDeviceInfo
    ]);
    const eventSource = createEventSource();
    const state = createCallSettingsState(options, adapter.getSnapshot());
    const controller = createCallSettingsController({
      options,
      state,
      settingsAdapter: adapter,
      mediaDevices: devices as any,
      eventSource: eventSource as unknown as RootScopeEventSource,
      toggleGroupCallSettings: vi.fn(async() => {})
    });

    controller.start();
    await controller.refreshDevices();

    expect(state.joinMuted).toBe(false);
    expect(controller.getDeviceLabel('audiooutput', 'speaker-a', 'Default')).toBe('Desk speakers');
    expect(controller.getDeviceLabel('audioinput', 'missing', 'Default')).toBe('Default');
    expect(devices.addEventListener).toHaveBeenCalledOnce();

    eventSource.dispatchGroupCallUpdate({id: 42, pFlags: {join_muted: true}});
    expect(state.joinMuted).toBe(true);

    controller.setDevice('microphone', 'mic-b');
    await Promise.resolve();
    expect(state.microphoneId).toBe('mic-b');
    expect((options.instance.setInputAudioDeviceId as ReturnType<typeof vi.fn>)).toHaveBeenCalledWith('mic-b');
    expect(adapter.getSnapshot().callDevices.microphoneId).toBe('mic-b');

    controller.dispose();
    expect(devices.removeEventListener).toHaveBeenCalledOnce();
    expect(eventSource.removeEventListener).toHaveBeenCalledOnce();
  });

  it('optimistically toggles noise suppression and rolls back a rejected join-muted update', async() => {
    const options = createGroupCallOptions();
    const {adapter} = createSettingsAdapter({callDevices: {noiseSuppression: true}});
    const toggleGroupCallSettings = vi.fn(async() => {
      throw new Error('offline');
    });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const state = createCallSettingsState(options, adapter.getSnapshot());
    const controller = createCallSettingsController({
      options,
      state,
      settingsAdapter: adapter,
      toggleGroupCallSettings
    });

    controller.toggleNoiseSuppression(false);
    await Promise.resolve();
    expect(state.noiseSuppression).toBe(false);
    expect(adapter.getSnapshot().callDevices.noiseSuppression).toBe(false);
    await controller.toggleJoinMuted(true);

    expect(toggleGroupCallSettings).toHaveBeenCalledWith(42, {joinMuted: true});
    expect(state.joinMuted).toBe(false);
    controller.dispose();
  });

  it('does not expose group-only state or actions for a peer-to-peer call', async() => {
    const options = createP2pOptions();
    const {adapter} = createSettingsAdapter({callDevices: {}});
    const toggleGroupCallSettings = vi.fn();
    const state = createCallSettingsState(options, adapter.getSnapshot());
    const controller = createCallSettingsController({
      options,
      state,
      settingsAdapter: adapter,
      toggleGroupCallSettings
    });

    expect(state.joinMuted).toBe(false);
    await controller.toggleJoinMuted(true);

    expect(toggleGroupCallSettings).not.toHaveBeenCalled();
    expect(state.joinMuted).toBe(false);
    controller.dispose();
  });
});
