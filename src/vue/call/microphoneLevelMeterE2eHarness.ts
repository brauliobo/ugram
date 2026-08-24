import {reactive} from 'vue';
import {mountVue, type VueMountHandle} from '@/vue';
import MicrophoneLevelMeter from '@/vue/call/MicrophoneLevelMeter.vue';
import type {MicrophoneLevelMeterOptions} from '@/vue/call/microphoneLevelMeterController';

type FakeTrack = {
  stopped: boolean,
  stop(): void,
  dispatchEvent(event: Event): boolean
};

function createFakeTrack(stoppedTracks: FakeTrack[]) {
  const track: FakeTrack = {
    stopped: false,
    stop() {
      track.stopped = true;
      stoppedTracks.push(track);
    },
    dispatchEvent: () => true
  };
  return track;
}

export function mountMicrophoneLevelMeterE2E() {
  const mediaDevices = navigator.mediaDevices;
  const originalGetUserMedia = mediaDevices.getUserMedia;
  const originalAudioContext = Object.getOwnPropertyDescriptor(window, 'AudioContext');
  const originalRequestAnimationFrame = Object.getOwnPropertyDescriptor(window, 'requestAnimationFrame');
  const originalCancelAnimationFrame = Object.getOwnPropertyDescriptor(window, 'cancelAnimationFrame');
  const stoppedTracks: FakeTrack[] = [];
  const requests: MediaStreamConstraints[] = [];
  const pendingFrames = new Map<number, FrameRequestCallback>();
  let nextFrame = 0;
  let currentLevel = 0;
  let activeAnalyser: {getByteFrequencyData(buffer: Uint8Array): void} | undefined;
  let suspendedContexts = 0;

  Object.defineProperty(mediaDevices, 'getUserMedia', {
    configurable: true,
    value: async(constraints: MediaStreamConstraints) => {
      requests.push(constraints);
      const track = createFakeTrack(stoppedTracks);
      return {
        getTracks: () => [track]
      } as unknown as MediaStream;
    }
  });

  class FakeAudioContext {
    createMediaStreamSource() {
      return {
        connect: () => {},
        disconnect: () => {}
      } as unknown as MediaStreamAudioSourceNode;
    }

    createAnalyser() {
      activeAnalyser = {
        getByteFrequencyData(buffer: Uint8Array) {
          buffer.fill(0);
          buffer[0] = currentLevel;
        }
      };
      return {
        frequencyBinCount: 4,
        fftSize: 0,
        smoothingTimeConstant: 0,
        disconnect: () => {},
        getByteFrequencyData(buffer: Uint8Array) {
          activeAnalyser?.getByteFrequencyData(buffer);
        }
      } as unknown as AnalyserNode;
    }

    suspend() {
      suspendedContexts += 1;
      return Promise.resolve();
    }
  }

  Object.defineProperty(window, 'AudioContext', {configurable: true, value: FakeAudioContext});
  Object.defineProperty(window, 'requestAnimationFrame', {
    configurable: true,
    value: (callback: FrameRequestCallback) => {
      const id = ++nextFrame;
      pendingFrames.set(id, callback);
      return id;
    }
  });
  Object.defineProperty(window, 'cancelAnimationFrame', {
    configurable: true,
    value: (id: number) => pendingFrames.delete(id)
  });

  const options = reactive<MicrophoneLevelMeterOptions>({deviceId: 'mic-a'});
  const host = document.createElement('div');
  host.id = 'microphone-level-meter-e2e-host';
  host.dataset.vueMountOwner = 'microphone-level-meter-e2e';
  document.body.append(host);
  const mountHandle: VueMountHandle = mountVue({
    component: MicrophoneLevelMeter,
    target: host,
    props: {options}
  });

  const restore = () => {
    Object.defineProperty(mediaDevices, 'getUserMedia', {
      configurable: true,
      value: originalGetUserMedia
    });
    for(const [target, property, descriptor] of [
      [window, 'AudioContext', originalAudioContext],
      [window, 'requestAnimationFrame', originalRequestAnimationFrame],
      [window, 'cancelAnimationFrame', originalCancelAnimationFrame]
    ] as const) {
      if(descriptor) Object.defineProperty(target, property, descriptor);
      else delete (target as any)[property];
    }
  };

  const driver = {
    setAmplitude(level: number) {
      currentLevel = level;
      const callback = pendingFrames.values().next().value as FrameRequestCallback | undefined;
      if(callback) {
        const id = pendingFrames.keys().next().value as number;
        pendingFrames.delete(id);
        callback(0);
      }
    },
    setDevice(deviceId: string) {
      options.deviceId = deviceId;
    },
    getState() {
      return {
        requests: requests.length,
        deviceIds: requests.map((request) => {
          const deviceId = (request.audio as MediaTrackConstraints)?.deviceId;
          return typeof deviceId === 'object' && deviceId !== null && 'exact' in deviceId ?
            (deviceId as ConstrainDOMStringParameters).exact : deviceId;
        }),
        stoppedTracks: stoppedTracks.length,
        suspendedContexts,
        active: Boolean(activeAnalyser)
      };
    },
    destroy() {
      mountHandle.unmount();
      host.remove();
      restore();
      delete (window as any).__microphoneLevelMeterVueE2E;
    }
  };

  (window as any).__microphoneLevelMeterVueE2E = driver;
  window.addEventListener('beforeunload', driver.destroy, {once: true});
}
