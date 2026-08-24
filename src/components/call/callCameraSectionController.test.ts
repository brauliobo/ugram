import {describe, expect, it, vi} from 'vitest';
import type {AppSettingsAdapter} from '@/vue/adapters';
vi.mock('@lib/calls/applyDeviceToActiveCall', () => ({default: vi.fn()}));
import {
  createCallCameraSectionController,
  createCallCameraSectionState
} from '@components/call/callCameraSectionController';
import type {StreamAcquisition} from '@lib/calls/helpers/acquireStream';

function createSettingsAdapter() {
  const settings = {callDevices: {cameraId: ''}};
  const adapter = {
    getSnapshot: () => settings,
    set: vi.fn(),
    setPath: vi.fn(async(path: readonly string[], value: unknown) => {
      if(path[0] === 'callDevices' && path[1] === 'cameraId') settings.callDevices.cameraId = String(value);
    }),
    subscribe: vi.fn(() => () => {})
  } as unknown as AppSettingsAdapter;

  return {adapter, settings};
}

function deferred<T>() {
  let resolve: (value: T) => void;
  const promise = new Promise<T>((resolvePromise) => {
    resolve = resolvePromise;
  });
  return {promise, resolve: resolve!};
}

function createMediaDevices() {
  return {
    enumerateDevices: vi.fn(async() => []),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn()
  };
}

describe('call camera section controller', () => {
  it('disposes an in-flight preview acquisition when the Vue owner unmounts', async() => {
    const pending = deferred<MediaStream>();
    const acquisition: StreamAcquisition = {
      promise: pending.promise,
      dispose: vi.fn()
    };
    const {adapter} = createSettingsAdapter();
    const state = createCallCameraSectionState(adapter.getSnapshot());
    const controller = createCallCameraSectionController({
      state,
      settingsAdapter: adapter,
      mediaDevices: createMediaDevices() as any,
      acquireStream: vi.fn(() => acquisition),
      getVideoConstraints: vi.fn((deviceId) => ({deviceId})),
      applyDeviceToActiveCall: vi.fn()
    });

    controller.start();
    controller.dispose();
    pending.resolve({} as MediaStream);
    await pending.promise;

    expect(acquisition.dispose).toHaveBeenCalledOnce();
    expect(state.previewStream).toBeUndefined();
  });

  it('applies a selected camera immediately and restarts the preview', async() => {
    const firstStream = {} as MediaStream;
    const secondStream = {} as MediaStream;
    const first: StreamAcquisition = {promise: Promise.resolve(firstStream), dispose: vi.fn()};
    const second: StreamAcquisition = {promise: Promise.resolve(secondStream), dispose: vi.fn()};
    const acquireStream = vi.fn()
    .mockReturnValueOnce(first)
    .mockReturnValueOnce(second);
    const applyDeviceToActiveCall = vi.fn();
    const {adapter, settings} = createSettingsAdapter();
    const state = createCallCameraSectionState(adapter.getSnapshot());
    const controller = createCallCameraSectionController({
      state,
      settingsAdapter: adapter,
      mediaDevices: createMediaDevices() as any,
      acquireStream,
      getVideoConstraints: vi.fn((deviceId) => ({deviceId})),
      applyDeviceToActiveCall
    });

    controller.start();
    await Promise.resolve();
    controller.setCamera('camera-b');
    await Promise.resolve();
    await Promise.resolve();

    expect(first.dispose).toHaveBeenCalledOnce();
    expect(applyDeviceToActiveCall).toHaveBeenCalledWith('camera', 'camera-b');
    expect(settings.callDevices.cameraId).toBe('camera-b');
    expect(state.previewStream).toBe(secondStream);
    controller.dispose();
    expect(second.dispose).toHaveBeenCalledOnce();
  });
});
