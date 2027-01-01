/**
 * Media capture and playback for a realm without devices: streams and tracks, one camera
 * and one microphone, the Web Audio graph nodes a call builds, and media elements that
 * accept a stream and play it.
 */
let nextId = 1;
const DEFAULT_DEVICES = ['audioinput', 'videoinput', 'audiooutput']
.map((kind) => ({kind, deviceId: `default-${kind}`, groupId: 'default', label: `Default ${kind}`}));
let activeDevices = DEFAULT_DEVICES;
let microphoneSignal = 0;

export function setMediaDevices(devices, {notify = true} = {}) {
  activeDevices = devices.map((device) => ({...device}));
  if(notify) {
    navigator.mediaDevices.dispatchEvent(new Event('devicechange'));
  }
}

function resetMediaDevices() {
  activeDevices = DEFAULT_DEVICES;
  microphoneSignal = 0;
}

export function setMicrophoneSignal(byteValue) {
  microphoneSignal = Math.max(0, Math.min(255, byteValue | 0));
}

export class MediaStreamTrack extends EventTarget {
  id = `track-${nextId++}`;
  enabled = true;
  muted = false;
  readyState = 'live';
  #settings;

  constructor(kind, label = kind, settings = {}) {
    super();
    this.#settings = {deviceId: `default-${kind}`, ...settings};
    Object.assign(this, {kind, label});
  }

  stop() {
    this.readyState = 'ended';
  }

  clone() {
    return new MediaStreamTrack(this.kind, this.label, this.#settings);
  }

  getSettings() {
    return {...this.#settings};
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
  denied = new Set();
  enumerationError;

  getUserMedia(constraints) {
    this.requests.push(constraints);
    const tracks = [];
    for(const kind of ['audio', 'video']) {
      const constraint = constraints[kind];
      if(!constraint) continue;
      if(this.denied.has(kind)) {
        return Promise.reject(new DOMException('Permission denied', 'NotAllowedError'));
      }
      const candidates = activeDevices.filter((device) => device.kind === kind + 'input');
      if(!candidates.length) {
        return Promise.reject(new DOMException('Device unavailable', 'NotFoundError'));
      }
      const {deviceId} = constraint;
      const preferred = typeof deviceId === 'string' ? deviceId : deviceId?.ideal;
      const exact = deviceId?.exact;
      const match = candidates.find((device) => device.deviceId === (exact ?? preferred));
      if(exact && !match) {
        return Promise.reject(new DOMException('Device not found', 'OverconstrainedError'));
      }
      const chosen = match ?? candidates[0];
      tracks.push(new MediaStreamTrack(kind, chosen.label, {
        deviceId: chosen.deviceId,
        ...(chosen.facingMode && {facingMode: chosen.facingMode})
      }));
    }
    return Promise.resolve(new MediaStream(tracks));
  }

  getDisplayMedia() {
    return Promise.resolve(new MediaStream([new MediaStreamTrack('video', 'screen')]));
  }

  enumerateDevices() {
    if(this.enumerationError) return Promise.reject(this.enumerationError);
    return Promise.resolve(activeDevices.map((device) => ({...device})));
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
    const read = (array) => array.fill(microphoneSignal);
    return node({frequencyBinCount: 512, fftSize: 1024, getByteFrequencyData: read, getByteTimeDomainData: read});
  }

  resume() {
    this.state = 'running';
    return Promise.resolve();
  }

  suspend() {
    this.state = 'suspended';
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
  resetMediaDevices();
  Object.assign(globalThis, {MediaStream, MediaStreamTrack, AudioContext});
  Object.assign(window, {MediaStream, MediaStreamTrack, AudioContext});
  Object.defineProperty(navigator, 'mediaDevices', {configurable: true, value: new MediaDevices()});
  HTMLCanvasElement.prototype.captureStream = () => new MediaStream([new MediaStreamTrack('video', 'canvas')]);
}

export function installBrowserCamera() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 480;
  const context = canvas.getContext('2d');
  navigator.mediaDevices.getUserMedia = async({video}) => {
    if(!video) throw new TypeError('Expected a camera request');
    const stream = canvas.captureStream();
    context.fillStyle = 'white';
    context.fillRect(0, 0, canvas.width, canvas.height);
    window.cameraTrack = stream.getVideoTracks()[0];
    return stream;
  };
  window.presentCameraImage = async(url) => {
    const image = new Image();
    image.src = url;
    await image.decode();
    context.drawImage(image, 24, 24, 432, 432);
  };
}
