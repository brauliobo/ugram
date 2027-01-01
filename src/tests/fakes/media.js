/**
 * Media capture and playback for a realm without devices: streams and tracks, one camera
 * and one microphone, the Web Audio graph nodes a call builds, and media elements that
 * accept a stream and play it.
 */
let nextId = 1;

export class MediaStreamTrack extends EventTarget {
  id = `track-${nextId++}`;
  enabled = true;
  muted = false;
  readyState = 'live';

  constructor(kind, label = kind) {
    super();
    Object.assign(this, {kind, label});
  }

  stop() {
    this.readyState = 'ended';
  }

  clone() {
    return new MediaStreamTrack(this.kind, this.label);
  }

  getSettings() {
    return {deviceId: `default-${this.kind}`};
  }

  getCapabilities() {
    return {};
  }

  getConstraints() {
    return {};
  }

  applyConstraints() {
    return Promise.resolve();
  }
}

export class MediaStream extends EventTarget {
  id = `stream-${nextId++}`;
  #tracks;

  constructor(source = []) {
    super();
    this.#tracks = [...(source instanceof MediaStream ? source.getTracks() : source)];
  }

  get active() {
    return this.#tracks.some((track) => track.readyState === 'live');
  }

  getTracks() {
    return [...this.#tracks];
  }

  getAudioTracks() {
    return this.#tracks.filter((track) => track.kind === 'audio');
  }

  getVideoTracks() {
    return this.#tracks.filter((track) => track.kind === 'video');
  }

  getTrackById(id) {
    return this.#tracks.find((track) => track.id === id) ?? null;
  }

  addTrack(track) {
    this.#tracks.includes(track) || this.#tracks.push(track);
  }

  removeTrack(track) {
    this.#tracks = this.#tracks.filter((other) => other !== track);
  }
}

class MediaDevices extends EventTarget {
  /** The constraints of every `getUserMedia` call. */
  requests = [];

  getUserMedia(constraints) {
    this.requests.push(constraints);
    return Promise.resolve(new MediaStream(['audio', 'video']
    .filter((kind) => constraints[kind])
    .map((kind) => new MediaStreamTrack(kind))));
  }

  getDisplayMedia() {
    return Promise.resolve(new MediaStream([new MediaStreamTrack('video', 'screen')]));
  }

  enumerateDevices() {
    return Promise.resolve(['audioinput', 'videoinput', 'audiooutput']
    .map((kind) => ({kind, deviceId: `default-${kind}`, groupId: 'default', label: `Default ${kind}`})));
  }

  getSupportedConstraints() {
    return {deviceId: true, echoCancellation: true, noiseSuppression: true, facingMode: true};
  }
}

const node = (extra) => ({connect() {}, disconnect() {}, start() {}, stop() {}, ...extra});
const param = () => ({value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}});

class AudioContext extends EventTarget {
  state = 'running';
  currentTime = 0;
  sampleRate = 48000;
  destination = node();

  createOscillator() {
    return node({frequency: param()});
  }

  createGain() {
    return node({gain: param()});
  }

  createMediaStreamSource() {
    return node();
  }

  createMediaStreamDestination() {
    return node({stream: new MediaStream([new MediaStreamTrack('audio')])});
  }

  createAnalyser() {
    const silence = (array) => array.fill(0);
    return node({frequencyBinCount: 512, fftSize: 1024, getByteFrequencyData: silence, getByteTimeDomainData: silence});
  }

  resume() {
    return Promise.resolve();
  }

  suspend() {
    return Promise.resolve();
  }

  close() {
    this.state = 'closed';
    return Promise.resolve();
  }
}

export function installMediaPlayback() {
  const nativeCanPlayType = HTMLMediaElement.prototype.canPlayType;
  Object.defineProperties(HTMLMediaElement.prototype, {
    sinkId: {configurable: true, writable: true, value: ''},
    setSinkId: {
      configurable: true,
      writable: true,
      value(deviceId) {
        this.sinkId = deviceId || '';
        return Promise.resolve();
      }
    },
    srcObject: {configurable: true, writable: true, value: null},
    duration: {configurable: true, writable: true, value: 2},
    play: {configurable: true, writable: true, value: () => Promise.resolve()},
    pause: {configurable: true, writable: true, value: () => {}},
    load: {configurable: true, writable: true, value: () => {}},
    canPlayType: {
      configurable: true,
      writable: true,
      value(type = '') {
        if(/^audio\/ogg\b/i.test(type)) {
          return /codecs\s*=/.test(type) ? 'probably' : 'maybe';
        }
        return nativeCanPlayType ? nativeCanPlayType.call(this, type) : '';
      }
    }
  });
  const mediaSrc = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'src');
  if(mediaSrc?.set) {
    Object.defineProperty(HTMLMediaElement.prototype, 'src', {
      ...mediaSrc,
      set(value) {
        mediaSrc.set.call(this, value);
        if(value) {
          queueMicrotask(() => {
            const ev = new Event('loadedmetadata');
            this.dispatchEvent(ev);
          });
        }
      }
    });
  }
}

export function installMedia() {
  Object.assign(globalThis, {MediaStream, MediaStreamTrack, AudioContext});
  Object.assign(window, {MediaStream, MediaStreamTrack, AudioContext});
  Object.defineProperty(navigator, 'mediaDevices', {configurable: true, value: new MediaDevices()});
  HTMLCanvasElement.prototype.captureStream = () => new MediaStream([new MediaStreamTrack('video', 'canvas')]);
}
