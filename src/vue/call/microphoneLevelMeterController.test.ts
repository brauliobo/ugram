import {
  createMicrophoneLevelMeterController,
  getPeakAmplitude
} from '@/vue/call/microphoneLevelMeterController';
import type {StreamAcquisition} from '@lib/calls/helpers/acquireStream';

function deferred<T>() {
  let resolve: (value: T) => void;
  let reject: (reason: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return {promise, resolve: resolve!, reject: reject!};
}

function createAudioHarness() {
  const frames = new Map<number, FrameRequestCallback>();
  let nextFrame = 0;
  const analyser = {
    frequencyBinCount: 4,
    fftSize: 0,
    smoothingTimeConstant: 0,
    disconnect: vi.fn(),
    getByteFrequencyData: vi.fn((buffer: Uint8Array) => {
      buffer[0] = 0;
      buffer[1] = 128;
      buffer[2] = 16;
      buffer[3] = 0;
    })
  } as unknown as AnalyserNode;
  const source = {
    connect: vi.fn(),
    disconnect: vi.fn()
  } as unknown as MediaStreamAudioSourceNode;
  const context = {
    createMediaStreamSource: vi.fn(() => source),
    createAnalyser: vi.fn(() => analyser),
    suspend: vi.fn(() => Promise.resolve())
  } as unknown as AudioContext;

  return {
    analyser,
    source,
    context,
    requestAnimationFrame: (callback: FrameRequestCallback) => {
      const id = ++nextFrame;
      frames.set(id, callback);
      return id;
    },
    cancelAnimationFrame: (id: number) => frames.delete(id),
    flushFrame() {
      const [id, callback] = frames.entries().next().value || [];
      if(id !== undefined) {
        frames.delete(id);
        callback?.(0);
      }
    }
  };
}

function createAcquisition(
  promise: Promise<MediaStream>,
  dispose = vi.fn()
): StreamAcquisition {
  return {promise, dispose};
}

describe('microphoneLevelMeterController', () => {
  it('normalizes the loudest analyser bin into the meter range', () => {
    expect(getPeakAmplitude(new Uint8Array([0, 64, 255, 120]))).toBe(1);
    expect(getPeakAmplitude(new Uint8Array([0, 64, 128, 120]))).toBe(128 / 255);
  });

  it('acquires with the selected device, renders amplitude, and disposes audio resources', async() => {
    const audio = createAudioHarness();
    const stream = {} as MediaStream;
    const acquisition = createAcquisition(Promise.resolve(stream));
    const acquire = vi.fn(() => acquisition);
    const getConstraints = vi.fn((deviceId?: string) => ({deviceId}));
    const amplitudes: number[] = [];
    const controller = createMicrophoneLevelMeterController({
      setAmplitude: (value) => amplitudes.push(value),
      setError: vi.fn(),
      acquireStream: acquire,
      getAudioConstraints: getConstraints,
      createAudioContext: () => audio.context,
      requestAnimationFrame: audio.requestAnimationFrame,
      cancelAnimationFrame: audio.cancelAnimationFrame
    });

    await controller.start('mic-a');
    audio.flushFrame();

    expect(getConstraints).toHaveBeenCalledWith('mic-a');
    expect(acquire).toHaveBeenCalledWith({audio: {deviceId: 'mic-a'}});
    expect(amplitudes[amplitudes.length - 1]).toBe(128 / 255);
    expect(audio.analyser.fftSize).toBe(256);
    expect(audio.analyser.smoothingTimeConstant).toBe(0.2);

    controller.dispose();

    expect(acquisition.dispose).toHaveBeenCalledOnce();
    expect(audio.source.disconnect).toHaveBeenCalledOnce();
    expect(audio.analyser.disconnect).toHaveBeenCalledOnce();
    expect(audio.context.suspend).toHaveBeenCalledOnce();
  });

  it('disposes the old acquisition before reacquiring a changed device', async() => {
    const audio = createAudioHarness();
    const first = deferred<MediaStream>();
    const second = deferred<MediaStream>();
    const firstAcquisition = createAcquisition(first.promise);
    const secondAcquisition = createAcquisition(second.promise);
    const acquire = vi.fn()
    .mockReturnValueOnce(firstAcquisition)
    .mockReturnValueOnce(secondAcquisition);
    const controller = createMicrophoneLevelMeterController({
      setAmplitude: vi.fn(),
      setError: vi.fn(),
      acquireStream: acquire,
      getAudioConstraints: (deviceId) => ({deviceId}),
      createAudioContext: () => audio.context,
      requestAnimationFrame: audio.requestAnimationFrame,
      cancelAnimationFrame: audio.cancelAnimationFrame
    });

    const firstStart = controller.start('mic-a');
    const secondStart = controller.start('mic-b');
    expect(firstAcquisition.dispose).toHaveBeenCalledOnce();

    first.resolve({} as MediaStream);
    second.resolve({} as MediaStream);
    await Promise.all([firstStart, secondStart]);

    expect(acquire).toHaveBeenNthCalledWith(1, {audio: {deviceId: 'mic-a'}});
    expect(acquire).toHaveBeenNthCalledWith(2, {audio: {deviceId: 'mic-b'}});
    expect(secondAcquisition.dispose).not.toHaveBeenCalled();

    controller.dispose();
    expect(secondAcquisition.dispose).toHaveBeenCalledOnce();
  });

  it('reports real acquisition errors and does not create audio resources', async() => {
    const error = new Error('microphone unavailable');
    const setError = vi.fn();
    const createAudioContext = vi.fn();
    const controller = createMicrophoneLevelMeterController({
      setAmplitude: vi.fn(),
      setError,
      acquireStream: () => createAcquisition(Promise.reject(error)),
      getAudioConstraints: () => ({} as MediaTrackConstraints),
      createAudioContext
    });

    await controller.start();

    expect(setError).toHaveBeenLastCalledWith('microphone unavailable');
    expect(createAudioContext).not.toHaveBeenCalled();
  });
});
