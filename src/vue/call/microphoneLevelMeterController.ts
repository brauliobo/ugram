import getAudioConstraints from '@lib/calls/helpers/getAudioConstraints';
import acquireStream, {type StreamAcquisition} from '@lib/calls/helpers/acquireStream';

export type MicrophoneLevelMeterOptions = {
  deviceId?: string,
  height?: number
};

export type MicrophoneLevelMeterControllerOptions = {
  setAmplitude: (amplitude: number) => void,
  setError: (error: string | undefined) => void,
  acquireStream?: typeof acquireStream,
  getAudioConstraints?: typeof getAudioConstraints,
  createAudioContext?: () => AudioContext,
  requestAnimationFrame?: (callback: FrameRequestCallback) => number,
  cancelAnimationFrame?: (handle: number) => void
};

export type MicrophoneLevelMeterController = {
  start(deviceId?: string): Promise<void>,
  dispose(): void
};

export function getPeakAmplitude(buffer: ArrayLike<number>): number {
  let peak = 0;
  for(let i = 0; i < buffer.length; i++) {
    if(buffer[i] > peak) peak = buffer[i];
  }
  return peak / 255;
}

function createDefaultAudioContext(): AudioContext {
  const AudioContextConstructor = window.AudioContext || (window as any).webkitAudioContext;
  return new AudioContextConstructor();
}

export function createMicrophoneLevelMeterController(
  options: MicrophoneLevelMeterControllerOptions
): MicrophoneLevelMeterController {
  const acquire = options.acquireStream || acquireStream;
  const getConstraints = options.getAudioConstraints || getAudioConstraints;
  const createContext = options.createAudioContext || createDefaultAudioContext;
  const requestFrame = options.requestAnimationFrame || window.requestAnimationFrame.bind(window);
  const cancelFrame = options.cancelAnimationFrame || window.cancelAnimationFrame.bind(window);

  let raf: number | undefined;
  let context: AudioContext | undefined;
  let source: MediaStreamAudioSourceNode | undefined;
  let analyser: AnalyserNode | undefined;
  let acquisition: StreamAcquisition | undefined;
  let buffer: Uint8Array | undefined;
  let disposed = false;

  const teardown = () => {
    if(raf !== undefined) {
      cancelFrame(raf);
      raf = undefined;
    }
    if(source) {
      try { source.disconnect(); } catch(_) {}
      source = undefined;
    }
    if(analyser) {
      try { analyser.disconnect(); } catch(_) {}
      analyser = undefined;
    }
    acquisition?.dispose();
    acquisition = undefined;
    buffer = undefined;
    if(context) {
      context.suspend().catch(() => {});
      context = undefined;
    }
    options.setAmplitude(0);
  };

  const start = async(deviceId?: string) => {
    if(disposed) return;

    teardown();
    options.setError(undefined);

    const current = acquisition = acquire({
      audio: getConstraints(deviceId)
    });
    let stream: MediaStream;
    try {
      stream = await current.promise;
    } catch(error) {
      const message = error instanceof Error ? error.message : String(error);
      options.setError(message);
      return;
    }

    if(!stream || disposed) return;

    context = createContext();
    source = context.createMediaStreamSource(stream);
    analyser = context.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.2;
    source.connect(analyser);
    buffer = new Uint8Array(analyser.frequencyBinCount);

    const tick = () => {
      if(!analyser || !buffer || disposed) return;
      analyser.getByteFrequencyData(buffer as Uint8Array<ArrayBuffer>);
      options.setAmplitude(getPeakAmplitude(buffer));
      raf = requestFrame(tick);
    };
    tick();
  };

  const dispose = () => {
    if(disposed) return;
    disposed = true;
    teardown();
  };

  return {start, dispose};
}
