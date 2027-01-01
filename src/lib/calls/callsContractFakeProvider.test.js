import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import backend, {
  BACKEND_EVENTS,
  getActiveProvider,
  registerProvider,
  setActiveProvider,
  unregisterProvider
} from '@backend';
import {BACKEND_CONTRACT, BACKEND_DOMAINS} from '@backend/contract';
import {MODEL_FEATURES} from '@backend/model/contract';
import {BACKEND_PROVIDER_CONSTANT_KEYS} from '@backend/constants';
import telegramModel from '@/backends/telegram/model';
import CALL_STATE from '@lib/calls/callState';
import {CallsController} from '@lib/calls/callsController';
import {registerCallDevicePreferencesPort} from '@lib/calls/ports';

vi.mock('@environment/callSupport', () => ({default: true}));
vi.mock('@environment/conferenceCallSupport', () => ({default: true}));

function makeAudioAsset() {
  return {
    play: vi.fn(),
    playIfDifferent: vi.fn(),
    stop: vi.fn()
  };
}

function pickModelFeatures(sourceModel, features) {
  const picked = {};
  for(const feature of features) {
    const featureDomains = MODEL_FEATURES[feature];
    if(!featureDomains) continue;
    for(const [domain, names] of Object.entries(featureDomains)) {
      if(!sourceModel[domain]) continue;
      picked[domain] ||= {};
      for(const name of names) {
        if(typeof sourceModel[domain][name] === 'function') {
          picked[domain][name] = sourceModel[domain][name];
        }
      }
    }
  }
  return picked;
}

/**
 * Minimal WhatsApp-style fake provider declaring ONLY `['core', 'calls']`.
 * Declares ONLY `start`, `accept`, `end`, `sendSignal` on `calls`, and throws
 * if any method from `calls.history`, `calls.debugReport`, `calls.group*`,
 * `calls.e2e`, or `calls.livestream` is accessed.
 */
function createMinimalCallsOnlyProvider() {
  const listeners = new Map();
  let seq = 0;
  const callsLog = [];

  const emit = (name, payload) => {
    for(const fn of [...(listeners.get(name) || [])]) {
      fn(payload);
    }
  };

  const events = {
    on(name, listener) {
      if(!listeners.has(name)) listeners.set(name, new Set());
      listeners.get(name).add(listener);
      return () => listeners.get(name)?.delete(listener);
    },
    addEventListener(name, listener) {
      if(!listeners.has(name)) listeners.set(name, new Set());
      listeners.get(name).add(listener);
    },
    removeEventListener(name, listener) {
      listeners.get(name)?.delete(listener);
    }
  };

  const callsImpl = {
    announceCall: vi.fn(async() => {}),
    getPeerSupport: vi.fn(async() => ({video: true})),
    start: vi.fn(({peerId, video}) => {
      const callId = `wa-call-${++seq}`;
      callsLog.push({op: 'start', callId, peerId, video});
      return {callId};
    }),
    accept: vi.fn(async({callId}) => {
      callsLog.push({op: 'accept', callId});
    }),
    end: vi.fn(async({callId, reason, duration, hadVideo}) => {
      callsLog.push({op: 'end', callId, reason, duration, hadVideo});
    }),
    sendSignal: vi.fn(async({callId, signal}) => {
      callsLog.push({op: 'sendSignal', callId, signal});
    }),
    encodeSignal: vi.fn(({signal}) => JSON.stringify(signal)),
    decodeSignal: vi.fn(({payload}) => JSON.parse(payload))
  };

  const constants = Object.fromEntries(BACKEND_PROVIDER_CONSTANT_KEYS.map((k) => [k, 0]));

  const features = ['core', 'calls'];
  const provider = {
    id: 'fake-calls-only',
    features,
    model: pickModelFeatures(telegramModel, features),
    events,
    constants,
    createService(domain) {
      if(domain === 'calls') {
        return new Proxy(callsImpl, {
          get(target, prop, receiver) {
            if(typeof prop === 'string' && !(prop in target) && prop !== 'then') {
              throw new Error(`Unexpected access to non-'calls' method: calls.${prop}`);
            }
            return Reflect.get(target, prop, receiver);
          }
        });
      }
      const contract = BACKEND_CONTRACT[domain];
      const stub = {};
      for(const method of contract.methodNames) {
        if(contract.methods[method].feature === 'core') {
          stub[method] = vi.fn();
        }
      }
      return stub;
    }
  };

  return {provider, callsImpl, callsLog, emit};
}

describe('C1 contract test: minimal provider declaring ONLY `calls` feature', () => {
  let previousProviderId;
  let unregisterDevicePrefs;
  let controller;

  beforeEach(() => {
    previousProviderId = getActiveProvider().id;
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    if(!window.AudioContext) {
      window.AudioContext = class FakeAudioContext {
        createMediaStreamDestination() { return {stream: {}}; }
        createGain() { return {connect: vi.fn()}; }
        close() {}
      };
    }
    if(!window.MediaStream) {
      window.MediaStream = class FakeMediaStream {
        getTracks() { return []; }
        getAudioTracks() { return []; }
        getVideoTracks() { return []; }
      };
    }
    unregisterDevicePrefs = registerCallDevicePreferencesPort({
      getPrefs: () => ({}),
      clearStaleDevice: () => {}
    });
  });

  afterEach(() => {
    controller?.destroy();
    controller = undefined;
    if(previousProviderId) {
      setActiveProvider(previousProviderId);
    }
    unregisterProvider('fake-calls-only');
    unregisterDevicePrefs?.();
    unregisterDevicePrefs = undefined;
    vi.restoreAllMocks();
  });

  it('runs a full outgoing 1:1 call without touching any other calls feature', async() => {
    const {provider, callsImpl, emit} = createMinimalCallsOnlyProvider();
    registerProvider(provider, {activate: true});

    expect(backend.supports('calls')).toBe(true);
    expect(backend.supports('calls.history')).toBe(false);
    expect(backend.supports('calls.debugReport')).toBe(false);
    expect(backend.supports('calls.group')).toBe(false);
    expect(backend.supports('calls.e2e')).toBe(false);
    expect(backend.supports('calls.livestream')).toBe(false);

    const audioAsset = makeAudioAsset();
    controller = new CallsController();
    controller.construct({audioAsset});

    const call = await controller.startCallInternal(42, true);
    expect(call.id).toBe('wa-call-1');
    expect(call.connectionState).toBe(CALL_STATE.REQUESTING);
    expect(callsImpl.start).toHaveBeenCalledWith({peerId: 42, video: true});

    const joinPhoneCallSpy = vi.spyOn(call, 'joinPhoneCall').mockResolvedValue(undefined);
    const processSignalSpy = vi.spyOn(call, 'processSignalingMessage').mockImplementation(() => {});
    vi.spyOn(call, 'stopPhoneCall').mockImplementation(() => {});

    emit(BACKEND_EVENTS.CALL_RINGING, {callId: 'wa-call-1', peerId: 42});
    expect(call.connectionState).toBe(CALL_STATE.PENDING);

    emit(BACKEND_EVENTS.CALL_CONNECTING, {callId: 'wa-call-1'});
    expect(call.connectionState).toBe(CALL_STATE.EXCHANGING_KEYS);

    emit(BACKEND_EVENTS.CALL_READY, {
      callId: 'wa-call-1',
      mediaConfig: {connections: [], iceTransportPolicy: 'all', initialVideo: true}
    });
    expect(joinPhoneCallSpy).toHaveBeenCalledWith([], true, true);

    await call.sendCallSignalingData({kind: 'channels', exchangeId: '1', contents: []});
    expect(callsImpl.sendSignal).toHaveBeenCalledWith({
      callId: 'wa-call-1',
      signal: {kind: 'channels', exchangeId: '1', contents: []}
    });

    emit(BACKEND_EVENTS.CALL_SIGNAL, {
      callId: 'wa-call-1',
      signal: {kind: 'channels', exchangeId: '1', contents: []}
    });
    expect(processSignalSpy).toHaveBeenCalledWith({kind: 'channels', exchangeId: '1', contents: []});

    call.onConnectionStateChange('connected');
    expect(call.connectionState).toBe(CALL_STATE.CONNECTED);

    // E2E emojis gracefully resolve undefined without calling calls.getVerificationEmojis
    await expect(call.getEmojisFingerprint()).resolves.toBeUndefined();

    // Remote end with needsDebug=true does NOT touch calls.debugReport
    emit(BACKEND_EVENTS.CALL_ENDED, {callId: 'wa-call-1', reason: 'hangup', needsDebug: true});
    expect(call.connectionState).toBe(CALL_STATE.CLOSED);
    expect(controller.instances.has('wa-call-1')).toBe(false);
    // Remote ended -> local end() must NOT be called back
    expect(callsImpl.end).not.toHaveBeenCalled();
  });

  it('supports end() during start() and end() during accept() with stable local callId', async() => {
    const {provider, callsImpl, emit} = createMinimalCallsOnlyProvider();
    registerProvider(provider, {activate: true});

    controller = new CallsController();
    controller.construct({audioAsset: makeAudioAsset()});

    // Cancel immediately while still REQUESTING (before CALL_RINGING)
    const outgoing = await controller.startCallInternal(77, false);
    vi.spyOn(outgoing, 'stopPhoneCall').mockImplementation(() => {});
    expect(outgoing.connectionState).toBe(CALL_STATE.REQUESTING);

    await outgoing.hangUp('hangup');
    expect(outgoing.connectionState).toBe(CALL_STATE.CLOSED);
    expect(callsImpl.end).toHaveBeenCalledWith({
      callId: 'wa-call-1',
      reason: 'hangup',
      duration: 0,
      hadVideo: false
    });

    // Cancel during accept() (before CALL_READY arrives)
    emit(BACKEND_EVENTS.CALL_INCOMING, {callId: 'wa-in-2', peerId: 88, video: false});
    const incoming = controller.instances.get('wa-in-2');
    expect(incoming.connectionState).toBe(CALL_STATE.PENDING);
    vi.spyOn(incoming, 'stopPhoneCall').mockImplementation(() => {});

    let resolveAccept;
    callsImpl.accept.mockImplementationOnce(() => new Promise((r) => { resolveAccept = r; }));
    const acceptPromise = incoming.acceptCall();
    await Promise.resolve();
    expect(incoming.connectionState).toBe(CALL_STATE.EXCHANGING_KEYS);

    await incoming.hangUp('hangup');
    resolveAccept();
    await acceptPromise;

    expect(incoming.connectionState).toBe(CALL_STATE.CLOSED);
    expect(callsImpl.end).toHaveBeenCalledWith({
      callId: 'wa-in-2',
      reason: 'hangup',
      duration: 0,
      hadVideo: false
    });
  });
});
