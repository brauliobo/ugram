import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {mockBackend} from '@/tests/helpers/mockBackend';
import {getTelegramInvoker, setTelegramInvoker, setTelegramRootScope} from '@/backends/telegram/transport';
import rootScope from '@lib/rootScope';
import CALL_STATE from '@lib/calls/callState';
import GROUP_CALL_STATE from '@lib/calls/groupCallState';
import {CallsController} from '@lib/calls/callsController';
import {GroupCallsController} from '@lib/calls/groupCallsController';
import GroupCallInstance from '@lib/calls/groupCallInstance';
import {registerCallDevicePreferencesPort} from '@lib/calls/ports';
import apiManagerProxy from '@lib/apiManagerProxy';

vi.mock('@environment/callSupport', () => ({default: true}));
vi.mock('@environment/conferenceCallSupport', () => ({default: true}));

function makeAudioAsset() {
  return {
    play: vi.fn(),
    playIfDifferent: vi.fn(),
    playWithTimeout: vi.fn(),
    stop: vi.fn(),
    cancelDelayedPlay: vi.fn(),
    createAudio: vi.fn()
  };
}

function flushMicrotasks() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function installTelegramRpcStub(handlers) {
  setTelegramInvoker((task) => {
    const fn = handlers[`${task.name}.${task.method}`] || handlers[task.method];
    if(fn) {
      return Promise.resolve(fn(...(task.args || [])));
    }
    return Promise.resolve(undefined);
  });
}

describe('Call signaling characterization suite (guards C1 transport extraction)', () => {
  let restoreBackend;
  let unregisterDevicePrefs;
  let previousInvoker;
  let controller;

  beforeEach(() => {
    restoreBackend = undefined;
    previousInvoker = getTelegramInvoker();
    setTelegramRootScope(rootScope);
    vi.spyOn(apiManagerProxy, 'invokeCrypto').mockImplementation(async(method) => {
      if(method === 'sha256') return new Uint8Array([10, 20, 30, 40]);
      if(method === 'get-emojis-fingerprint') return ['1f600', '1f601', '1f602', '1f603'];
      return new Uint8Array([1, 2, 3]);
    });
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
    controller?.destroy?.();
    controller = undefined;
    restoreBackend?.();
    restoreBackend = undefined;
    setTelegramInvoker(previousInvoker);
    unregisterDevicePrefs?.();
    unregisterDevicePrefs = undefined;
    vi.restoreAllMocks();
  });

  it('incoming 1:1 call: requested -> accept -> verified phoneCall -> onCallReady', async() => {
    const receivedCall = vi.fn(async() => true);
    const generateDh = vi.fn(async() => ({
      a: new Uint8Array([1]),
      g_a: new Uint8Array([2]),
      g_a_hash: new Uint8Array([99]),
      p: new Uint8Array([3])
    }));
    const acceptCall = vi.fn(async() => ({_: 'phone.phoneCall'}));
    const savePhonePhoneCall = vi.fn(async() => {});
    const computeKey = vi.fn(async() => ({
      key: new Uint8Array(256).fill(7),
      key_fingerprint: 'fp-123'
    }));
    installTelegramRpcStub({
      receivedCall,
      generateDh,
      acceptCall,
      savePhonePhoneCall,
      computeKey,
      discardCall: vi.fn(async() => true),
      getCallConfig: vi.fn(async() => ({}))
    });

    const audioAsset = makeAudioAsset();
    controller = new CallsController();
    controller.construct({audioAsset});

    rootScope.dispatchEvent('call_update', {
      _: 'phoneCallRequested',
      id: 'in-1',
      admin_id: 501,
      g_a_hash: new Uint8Array([10, 20, 30, 40]),
      pFlags: {}
    });

    const instance = controller.getCallByUserId(501);
    expect(instance).toBeDefined();
    expect(instance.isOutgoing).toBe(false);
    expect(instance.connectionState).toBe(CALL_STATE.PENDING);
    expect(receivedCall).toHaveBeenCalledWith('in-1');
    expect(audioAsset.play).toHaveBeenCalledWith({name: 'incoming', loop: true});

    const joinSpy = vi.spyOn(instance, 'joinPhoneCall').mockResolvedValue(undefined);
    await instance.acceptCall();
    await flushMicrotasks();

    expect(instance.connectionState).toBe(CALL_STATE.EXCHANGING_KEYS);
    expect(acceptCall).toHaveBeenCalledWith('in-1', expect.objectContaining({_: 'phoneCallProtocol'}), new Uint8Array([2]));
    expect(savePhonePhoneCall).toHaveBeenCalledWith({_: 'phone.phoneCall'});

    // Server delivers final phoneCall with peer g_a matching g_a_hash and key_fingerprint
    rootScope.dispatchEvent('call_update', {
      _: 'phoneCall',
      id: 'in-1',
      g_a_or_b: new Uint8Array([55, 66]),
      key_fingerprint: 'fp-123',
      connections: [],
      pFlags: {}
    });
    await flushMicrotasks();

    expect(computeKey).toHaveBeenCalled();
    expect(joinSpy).toHaveBeenCalledOnce();
    const emojis = await instance.getEmojisFingerprint();
    expect(emojis).toHaveLength(4);
  });

  it('outgoing 1:1 call: startCallInternal -> REQUESTING -> PENDING -> phoneCallAccepted -> confirmCall -> onCallReady', async() => {
    const getCallConfig = vi.fn(async() => ({}));
    const getProfile = vi.fn(async() => ({_: 'userFull', pFlags: {video_calls_available: true}}));
    const generateDh = vi.fn(async() => ({
      a: new Uint8Array([5]),
      g_a: new Uint8Array([6]),
      g_a_hash: new Uint8Array([7]),
      p: new Uint8Array([8])
    }));
    const requestCall = vi.fn(async() => ({
      _: 'phoneCallWaiting',
      id: 'out-99',
      participant_id: 808,
      pFlags: {video: true}
    }));
    const computeKey = vi.fn(async() => ({
      key: new Uint8Array(256).fill(9),
      key_fingerprint: 'fp-out'
    }));
    const connection = {_: 'phoneConnectionWebrtc', ip: '192.0.2.1', ipv6: '', port: 1400, username: 'u', password: 'p', pFlags: {turn: true}};
    const confirmCall = vi.fn(async() => ({
      _: 'phone.phoneCall',
      phone_call: {_: 'phoneCall', id: 'out-99', connections: [connection], pFlags: {video: true, p2p_allowed: true}},
      users: []
    }));
    const savePhonePhoneCall = vi.fn(async() => {});

    installTelegramRpcStub({
      getProfile,
      getCallConfig,
      generateDh,
      requestCall,
      computeKey,
      confirmCall,
      savePhonePhoneCall,
      discardCall: vi.fn(async() => true)
    });

    const audioAsset = makeAudioAsset();
    controller = new CallsController();
    controller.construct({audioAsset});

    const instance = await controller.startCallInternal(808, true);
    expect(instance.connectionState).toBe(CALL_STATE.REQUESTING);
    await flushMicrotasks();

    expect(instance.isOutgoing).toBe(true);
    expect(instance.connectionState).toBe(CALL_STATE.PENDING);
    expect(requestCall).toHaveBeenCalledWith(808, expect.objectContaining({_: 'phoneCallProtocol'}), new Uint8Array([7]), true);
    expect(audioAsset.play).toHaveBeenCalledWith({name: 'outgoing', loop: true});

    const joinSpy = vi.spyOn(instance, 'joinPhoneCall').mockResolvedValue(undefined);
    rootScope.dispatchEvent('call_update', {
      _: 'phoneCallAccepted',
      id: 'out-99',
      g_b: new Uint8Array([12, 13]),
      pFlags: {}
    });
    await flushMicrotasks();

    expect(computeKey).toHaveBeenCalledWith(new Uint8Array([12, 13]), new Uint8Array([5]), new Uint8Array([8]));
    expect(confirmCall).toHaveBeenCalledWith('out-99', expect.objectContaining({_: 'phoneCallProtocol'}), new Uint8Array([6]), 'fp-out');
    expect(savePhonePhoneCall).toHaveBeenCalled();
    expect(joinSpy).toHaveBeenCalledExactlyOnceWith([expect.objectContaining({ip: '192.0.2.1', isTurn: true})], true, true);
  });

  it('cancel during start(): end() while REQUESTING discards as soon as requestCall resolves', async() => {
    let resolveRequest;
    const discardCall = vi.fn(async() => true);
    installTelegramRpcStub({
      getProfile: async() => ({_: 'userFull', pFlags: {video_calls_available: false}}),
      getCallConfig: async() => ({}),
      generateDh: async() => ({a: new Uint8Array([1]), g_a: new Uint8Array([2]), g_a_hash: new Uint8Array([3]), p: new Uint8Array([4])}),
      requestCall: () => new Promise((r) => { resolveRequest = r; }),
      discardCall
    });

    controller = new CallsController();
    controller.construct({audioAsset: makeAudioAsset()});

    const call = await controller.startCallInternal(909, false);
    vi.spyOn(call, 'stopPhoneCall').mockImplementation(() => {});
    await flushMicrotasks();

    // User cancels while requestCall is still pending
    await call.hangUp('hangup');
    expect(call.connectionState).toBe(CALL_STATE.CLOSED);
    expect(discardCall).not.toHaveBeenCalled();

    // Server responds later -> transport immediately discards it
    resolveRequest({_: 'phoneCallWaiting', id: 'late-909', participant_id: 909, pFlags: {}});
    await flushMicrotasks();

    expect(discardCall).toHaveBeenCalledWith('late-909', 0, {_: 'phoneCallDiscardReasonHangup'}, false);
  });

  it('declined 1:1 call: remote busy plays busy tone; local decline sends discardCall', async() => {
    const discardCall = vi.fn(async() => true);
    installTelegramRpcStub({
      getProfile: async() => ({_: 'userFull', pFlags: {}}),
      getCallConfig: async() => ({}),
      generateDh: async() => ({a: new Uint8Array([1]), g_a: new Uint8Array([2]), g_a_hash: new Uint8Array([3]), p: new Uint8Array([4])}),
      requestCall: async() => ({_: 'phoneCallWaiting', id: 'busy-1', participant_id: 201, pFlags: {}}),
      receivedCall: async() => true,
      discardCall
    });

    const audioAsset = makeAudioAsset();
    controller = new CallsController();
    controller.construct({audioAsset});

    // Case 1: remote declines outgoing call with busy
    const outgoing = await controller.startCallInternal(201, false);
    vi.spyOn(outgoing, 'stopPhoneCall').mockImplementation(() => {});
    await flushMicrotasks();

    rootScope.dispatchEvent('call_update', {
      _: 'phoneCallDiscarded',
      id: 'busy-1',
      reason: {_: 'phoneCallDiscardReasonBusy'},
      pFlags: {}
    });
    await flushMicrotasks();

    expect(outgoing.connectionState).toBe(CALL_STATE.CLOSED);
    expect(controller.instances.has(outgoing.id)).toBe(false);
    expect(audioAsset.play).toHaveBeenCalledWith({name: 'busy'});
    expect(discardCall).not.toHaveBeenCalled();

    // Case 2: local user declines incoming call
    rootScope.dispatchEvent('call_update', {
      _: 'phoneCallRequested',
      id: 'decl-2',
      admin_id: 202,
      pFlags: {}
    });
    const incoming = controller.getCallByUserId(202);
    vi.spyOn(incoming, 'stopPhoneCall').mockImplementation(() => {});
    await incoming.hangUp('busy');

    expect(incoming.connectionState).toBe(CALL_STATE.CLOSED);
    expect(discardCall).toHaveBeenCalledWith('decl-2', 0, {_: 'phoneCallDiscardReasonBusy'}, false);
  });

  it('dropped 1:1 call: ICE failure and forged DH commitment/fingerprint both hang up with disconnect', async() => {
    const discardCall = vi.fn(async() => true);
    const computeKey = vi.fn(async() => ({
      key: new Uint8Array(256).fill(1),
      key_fingerprint: 'expected-fp'
    }));
    installTelegramRpcStub({
      getProfile: async() => ({_: 'userFull', pFlags: {}}),
      getCallConfig: async() => ({}),
      generateDh: async() => ({a: new Uint8Array([1]), g_a: new Uint8Array([2]), g_a_hash: new Uint8Array([3]), p: new Uint8Array([4])}),
      requestCall: async() => ({_: 'phoneCallWaiting', id: 'drop-1', participant_id: 301, pFlags: {}}),
      receivedCall: async() => true,
      acceptCall: async() => ({_: 'phone.phoneCall'}),
      savePhonePhoneCall: async() => {},
      computeKey,
      discardCall
    });

    const audioAsset = makeAudioAsset();
    controller = new CallsController();
    controller.construct({audioAsset});

    // Subcase A: ICE / P2P connection drops ('failed') -> sends discardCall
    const dropped = await controller.startCallInternal(301, false);
    vi.spyOn(dropped, 'stopPhoneCall').mockImplementation(() => {});
    await flushMicrotasks();
    dropped.onUpdate({'@type': 'updatePhoneCallConnectionState', connectionState: 'connected'});
    expect(dropped.connectionState).toBe(CALL_STATE.CONNECTED);
    expect(dropped.connectedAt).toBeDefined();

    dropped.onUpdate({'@type': 'updatePhoneCallConnectionState', connectionState: 'failed'});
    await flushMicrotasks();
    expect(dropped.connectionState).toBe(CALL_STATE.CLOSED);
    expect(discardCall).toHaveBeenCalledWith('drop-1', expect.any(Number), {_: 'phoneCallDiscardReasonDisconnect'}, false);

    // Subcase B: forged g_a_hash fails commitment check and discards without exposing SAS
    rootScope.dispatchEvent('call_update', {
      _: 'phoneCallRequested',
      id: 'drop-2',
      admin_id: 302,
      g_a_hash: new Uint8Array([1, 2, 3, 4]),
      pFlags: {}
    });
    const forgedHash = controller.getCallByUserId(302);
    vi.spyOn(forgedHash, 'stopPhoneCall').mockImplementation(() => {});
    await forgedHash.acceptCall();
    await flushMicrotasks();

    rootScope.dispatchEvent('call_update', {
      _: 'phoneCall',
      id: 'drop-2',
      g_a_or_b: new Uint8Array([9, 9]),
      key_fingerprint: 'expected-fp',
      pFlags: {}
    });
    await flushMicrotasks();
    expect(forgedHash.connectionState).toBe(CALL_STATE.CLOSED);
    await expect(forgedHash.getEmojisFingerprint()).resolves.toBeUndefined();

    // Subcase C: matching hash but wrong key_fingerprint fails before exposing SAS
    rootScope.dispatchEvent('call_update', {
      _: 'phoneCallRequested',
      id: 'drop-3',
      admin_id: 303,
      g_a_hash: new Uint8Array([10, 20, 30, 40]),
      pFlags: {}
    });
    const forgedFp = controller.getCallByUserId(303);
    vi.spyOn(forgedFp, 'stopPhoneCall').mockImplementation(() => {});
    await forgedFp.acceptCall();
    await flushMicrotasks();
    vi.mocked(apiManagerProxy.invokeCrypto).mockResolvedValueOnce(new Uint8Array([10, 20, 30, 40]));

    rootScope.dispatchEvent('call_update', {
      _: 'phoneCall',
      id: 'drop-3',
      g_a_or_b: new Uint8Array([9, 9]),
      key_fingerprint: 'wrong-fp',
      pFlags: {}
    });
    await flushMicrotasks();
    expect(forgedFp.connectionState).toBe(CALL_STATE.CLOSED);
    await expect(forgedFp.getEmojisFingerprint()).resolves.toBeUndefined();
  });

  it('migrated to conference: closes 1:1 without discardCall and preserves one-shot snapshot', async() => {
    const discardCall = vi.fn(async() => true);
    installTelegramRpcStub({
      getProfile: async() => ({_: 'userFull', pFlags: {}}),
      getCallConfig: async() => ({}),
      generateDh: async() => ({a: new Uint8Array([1]), g_a: new Uint8Array([2]), g_a_hash: new Uint8Array([3]), p: new Uint8Array([4])}),
      requestCall: async() => ({_: 'phoneCallWaiting', id: 'mig-1', participant_id: 404, pFlags: {}}),
      discardCall
    });

    const audioAsset = makeAudioAsset();
    controller = new CallsController();
    controller.construct({audioAsset});

    const call = await controller.startCallInternal(404, false);
    await flushMicrotasks();
    call.connectedAt = Date.now() - 12_000;
    call.emojisFingerprint = ['😀', '😁', '😂', '😃'];
    const stopSpy = vi.spyOn(call, 'stopPhoneCall').mockImplementation(() => {});

    rootScope.dispatchEvent('call_update', {
      _: 'phoneCallDiscarded',
      id: 'mig-1',
      reason: {_: 'phoneCallDiscardReasonMigrateConferenceCall'},
      pFlags: {}
    });
    await flushMicrotasks();

    expect(call.connectionState).toBe(CALL_STATE.CLOSED);
    expect(stopSpy).toHaveBeenCalledOnce();
    expect(discardCall).not.toHaveBeenCalled();
    expect(audioAsset.stop).toHaveBeenCalled();

    const snap = controller.consumeMigratedCallSnapshot();
    expect(snap).toMatchObject({
      interlocutorUserId: 404,
      emojisFingerprint: ['😀', '😁', '😂', '😃']
    });
    expect(snap.duration).toBeGreaterThanOrEqual(11);
    expect(controller.consumeMigratedCallSnapshot()).toBeUndefined();
  });

  it('group call join/leave and participant state transitions via GroupCallsController', async() => {
    const hangUpRpc = vi.fn(async() => {});
    installTelegramRpcStub({hangUp: hangUpRpc});

    const audioAsset = makeAudioAsset();
    const gcc = new GroupCallsController();
    gcc.construct({audioAsset, createPttController: () => ({destroy: vi.fn(), isTalking: false})});

    const instance = new GroupCallInstance({
      id: 'gc-join-1',
      chatId: 555,
      createPttController: () => ({destroy: vi.fn(), isTalking: false})
    });
    const connection = {iceConnectionState: 'connected'};
    const closeConnectionAndStream = vi.fn(() => {
      connection.iceConnectionState = 'closed';
    });
    const streamManager = {
      inputStream: {getAudioTracks: () => []},
      stop: vi.fn()
    };
    instance.connections = {
      main: {
        connection,
        streamManager,
        sources: {audio: {source: 4242}},
        description: {getEntryBySource: () => undefined},
        closeConnectionAndStream
      }
    };
    gcc.setCurrentGroupCall(instance);

    const setMutedSpy = vi.spyOn(instance, 'setMuted').mockImplementation(() => {});
    const states = [];
    instance.addEventListener('state', (s) => states.push(s));

    rootScope.dispatchEvent('group_call_participant', {
      groupCallId: 'gc-join-1',
      participant: {
        _: 'groupCallParticipant',
        peer: {_: 'peerUser', user_id: 1},
        source: 4242,
        pFlags: {self: true, can_self_unmute: true, muted: true}
      }
    });
    expect(instance.state).toBe(GROUP_CALL_STATE.MUTED);
    expect(setMutedSpy).toHaveBeenCalledWith(true);

    rootScope.dispatchEvent('group_call_participant', {
      groupCallId: 'gc-join-1',
      participant: {
        _: 'groupCallParticipant',
        peer: {_: 'peerUser', user_id: 1},
        source: 4242,
        pFlags: {self: true, can_self_unmute: true}
      }
    });
    expect(instance.state).toBe(GROUP_CALL_STATE.UNMUTED);

    await instance.hangUp(false);
    expect(closeConnectionAndStream).toHaveBeenCalledWith(true);
    expect(instance.state).toBe(GROUP_CALL_STATE.CLOSED);
    expect(hangUpRpc).toHaveBeenCalledWith('gc-join-1', 4242);
    expect(states).toContain(GROUP_CALL_STATE.CLOSED);
  });

  it('group call reconnect: provider liveness watcher emits GROUP_CALL_REJOIN_NEEDED only when SFU drops local source', async() => {
    const checkGroupCall = vi.fn();
    installTelegramRpcStub({checkGroupCall});

    const onSsrcRecovery = vi.fn(async() => {});
    const instance = new GroupCallInstance({
      id: 'gc-reconn-1',
      chatId: 666,
      createPttController: () => ({destroy: vi.fn(), isTalking: false}),
      onSsrcRecovery
    });
    instance.connections = {
      main: {
        connection: {iceConnectionState: 'connected'},
        streamManager: {stop: vi.fn()},
        sources: {audio: {source: -100}}
      }
    };

    // Initial check triggered by startSsrcRecovery() -> SFU sees our SSRC -> no recovery
    checkGroupCall.mockResolvedValueOnce([-100]);
    instance.startSsrcRecovery();
    await flushMicrotasks();
    expect(checkGroupCall).toHaveBeenCalledWith('gc-reconn-1', [(-100) >>> 0]);
    expect(onSsrcRecovery).not.toHaveBeenCalled();

    // Next check -> SFU dropped our SSRC -> emits GROUP_CALL_REJOIN_NEEDED -> triggers onSsrcRecovery
    checkGroupCall.mockResolvedValueOnce([]);
    await instance.checkSsrcRecovery();
    await flushMicrotasks();
    expect(onSsrcRecovery).toHaveBeenCalledWith([(-100) >>> 0]);

    instance.cleanup();
  });
});
