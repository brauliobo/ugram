import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {mockBackend} from '@/tests/helpers/mockBackend';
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
vi.mock('@lib/apiManagerProxy', () => ({
  default: {
    invokeCrypto: vi.fn(async(method) => {
      if(method === 'sha256') return new Uint8Array([10, 20, 30, 40]);
      if(method === 'get-emojis-fingerprint') return [[0x1F600], [0x1F601], [0x1F602], [0x1F603]];
      return new Uint8Array([1, 2, 3]);
    }),
    serviceMessagePort: {
      addEventListener: vi.fn(),
      invokeVoid: vi.fn()
    }
  }
}));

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

describe('Call signaling characterization suite (guards C1 transport extraction)', () => {
  let restoreBackend;
  let unregisterDevicePrefs;

  beforeEach(() => {
    restoreBackend = undefined;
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
    restoreBackend?.();
    restoreBackend = undefined;
    unregisterDevicePrefs?.();
    unregisterDevicePrefs = undefined;
    vi.restoreAllMocks();
  });

  it('incoming 1:1 call: requested -> accept -> verified phoneCall -> joinCall', async() => {
    const receivedCall = vi.fn(async() => true);
    const generateDh = vi.fn(async() => ({
      a: new Uint8Array([1]),
      g_a: new Uint8Array([2]),
      g_a_hash: new Uint8Array([99]),
      p: new Uint8Array([3])
    }));
    const acceptCall = vi.fn(async() => ({_: 'phone.phoneCall'}));
    const saveCallState = vi.fn(async() => {});
    const computeKey = vi.fn(async() => ({
      key: new Uint8Array(256).fill(7),
      key_fingerprint: 'fp-123'
    }));
    restoreBackend = mockBackend({
      calls: {
        receivedCall,
        generateDh,
        acceptCall,
        saveCallState,
        computeKey,
        discardCall: vi.fn(async() => true)
      }
    });

    const audioAsset = makeAudioAsset();
    const controller = new CallsController();
    controller.construct({audioAsset});

    rootScope.dispatchEvent('call_update', {
      _: 'phoneCallRequested',
      id: 'in-1',
      admin_id: 501,
      g_a_hash: new Uint8Array([10, 20, 30, 40]),
      pFlags: {}
    });

    const instance = controller.instances.get('in-1');
    expect(instance).toBeDefined();
    expect(instance.isOutgoing).toBe(false);
    expect(instance.connectionState).toBe(CALL_STATE.PENDING);
    expect(receivedCall).toHaveBeenCalledWith('in-1');
    expect(audioAsset.play).toHaveBeenCalledWith({name: 'incoming', loop: true});

    const joinSpy = vi.spyOn(instance, 'joinCall').mockImplementation(() => {});
    await instance.acceptCall();
    await flushMicrotasks();

    expect(instance.connectionState).toBe(CALL_STATE.EXCHANGING_KEYS);
    expect(acceptCall).toHaveBeenCalledWith('in-1', instance.protocol, new Uint8Array([2]));
    expect(saveCallState).toHaveBeenCalledWith({_: 'phone.phoneCall'});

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
    expect(instance.dh.g_a).toEqual(new Uint8Array([55, 66]));
    expect(instance.encryptionKey).toEqual(new Uint8Array(256).fill(7));
    expect(joinSpy).toHaveBeenCalledOnce();
  });

  it('outgoing 1:1 call: startCallInternal -> REQUESTING -> PENDING -> phoneCallAccepted -> confirmCall -> joinCall', async() => {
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
    const confirmCall = vi.fn(async() => ({_: 'phone.phoneCall', call: {_: 'phoneCall', id: 'out-99'}}));
    const saveCallState = vi.fn(async() => {});

    restoreBackend = mockBackend({
      profile: {getProfile},
      calls: {
        getCallConfig,
        generateDh,
        requestCall,
        computeKey,
        confirmCall,
        saveCallState,
        discardCall: vi.fn(async() => true)
      }
    });

    const audioAsset = makeAudioAsset();
    const controller = new CallsController();
    controller.construct({audioAsset});

    await controller.startCallInternal(808, true);
    await flushMicrotasks();

    const instance = controller.instances.get('out-99');
    expect(instance).toBeDefined();
    expect(instance.isOutgoing).toBe(true);
    expect(instance.connectionState).toBe(CALL_STATE.PENDING);
    expect(requestCall).toHaveBeenCalledWith(808, instance.protocol, new Uint8Array([7]), true);
    expect(audioAsset.play).toHaveBeenCalledWith({name: 'outgoing', loop: true});

    const joinSpy = vi.spyOn(instance, 'joinCall').mockImplementation(() => {});
    rootScope.dispatchEvent('call_update', {
      _: 'phoneCallAccepted',
      id: 'out-99',
      g_b: new Uint8Array([12, 13]),
      pFlags: {}
    });
    await flushMicrotasks();

    expect(computeKey).toHaveBeenCalledWith(new Uint8Array([12, 13]), new Uint8Array([5]), new Uint8Array([8]));
    expect(confirmCall).toHaveBeenCalledWith('out-99', instance.protocol, new Uint8Array([6]), 'fp-out');
    expect(saveCallState).toHaveBeenCalled();
    expect(joinSpy).toHaveBeenCalledOnce();
  });

  it('declined 1:1 call: remote busy plays busy tone; local decline sends discardCall', async() => {
    const discardCall = vi.fn(async() => true);
    restoreBackend = mockBackend({
      calls: {
        receivedCall: vi.fn(async() => true),
        discardCall
      }
    });

    const audioAsset = makeAudioAsset();
    const controller = new CallsController();
    controller.construct({audioAsset});

    // Case 1: remote declines outgoing call with busy
    const outgoing = controller.createCallInstance({isOutgoing: true, interlocutorUserId: 201});
    outgoing.setPhoneCall({_: 'phoneCallWaiting', id: 'busy-1', pFlags: {}});
    outgoing.overrideConnectionState(CALL_STATE.PENDING);
    vi.spyOn(outgoing, 'stopPhoneCall').mockImplementation(() => {});

    rootScope.dispatchEvent('call_update', {
      _: 'phoneCallDiscarded',
      id: 'busy-1',
      reason: {_: 'phoneCallDiscardReasonBusy'},
      pFlags: {}
    });
    await flushMicrotasks();

    expect(outgoing.connectionState).toBe(CALL_STATE.CLOSED);
    expect(controller.instances.has('busy-1')).toBe(false);
    expect(audioAsset.play).toHaveBeenCalledWith({name: 'busy'});
    expect(discardCall).not.toHaveBeenCalled();

    // Case 2: local user declines incoming call
    rootScope.dispatchEvent('call_update', {
      _: 'phoneCallRequested',
      id: 'decl-2',
      admin_id: 202,
      pFlags: {}
    });
    const incoming = controller.instances.get('decl-2');
    vi.spyOn(incoming, 'stopPhoneCall').mockImplementation(() => {});
    await incoming.hangUp('phoneCallDiscardReasonBusy');

    expect(incoming.connectionState).toBe(CALL_STATE.CLOSED);
    expect(discardCall).toHaveBeenCalledWith('decl-2', 0, {_: 'phoneCallDiscardReasonBusy'}, false);
  });

  it('dropped 1:1 call: ICE failure and forged DH commitment/fingerprint both hang up with disconnect', async() => {
    const discardCall = vi.fn(async() => true);
    const computeKey = vi.fn(async() => ({
      key: new Uint8Array(256).fill(1),
      key_fingerprint: 'expected-fp'
    }));
    restoreBackend = mockBackend({
      calls: {
        receivedCall: vi.fn(async() => true),
        computeKey,
        discardCall
      }
    });

    const audioAsset = makeAudioAsset();
    const controller = new CallsController();
    controller.construct({audioAsset});

    // Subcase A: ICE / P2P connection drops ('failed')
    const dropped = controller.createCallInstance({isOutgoing: true, interlocutorUserId: 301});
    dropped.setPhoneCall({_: 'phoneCall', id: 'drop-1', pFlags: {}});
    vi.spyOn(dropped, 'stopPhoneCall').mockImplementation(() => {});
    dropped.onUpdate({'@type': 'updatePhoneCallConnectionState', connectionState: 'connected'});
    expect(dropped.connectionState).toBe(CALL_STATE.CONNECTED);
    expect(dropped.connectedAt).toBeDefined();

    dropped.onUpdate({'@type': 'updatePhoneCallConnectionState', connectionState: 'failed'});
    await flushMicrotasks();
    expect(dropped.connectionState).toBe(CALL_STATE.CLOSED);
    // Characterization note: today's code sets p2pConnectionState = 'failed' (making
    // connectionState === CLOSED and isClosing === true) BEFORE calling hangUp(),
    // so hangUp() exits early and never sends discardCall on ICE failure.
    expect(discardCall).not.toHaveBeenCalled();

    // Subcase B: forged g_a_hash fails commitment check before touching dh.g_a
    const forgedHash = controller.createCallInstance({isOutgoing: false, interlocutorUserId: 302});
    forgedHash.setPhoneCall({_: 'phoneCallRequested', id: 'drop-2', pFlags: {}});
    forgedHash.dh = {g_a_hash: new Uint8Array([1, 2, 3, 4]), b: new Uint8Array([1]), p: new Uint8Array([2])};
    vi.spyOn(forgedHash, 'stopPhoneCall').mockImplementation(() => {});

    rootScope.dispatchEvent('call_update', {
      _: 'phoneCall',
      id: 'drop-2',
      g_a_or_b: new Uint8Array([9, 9]),
      key_fingerprint: 'expected-fp',
      pFlags: {}
    });
    await flushMicrotasks();
    expect(forgedHash.dh.g_a).toBeUndefined();
    expect(forgedHash.connectionState).toBe(CALL_STATE.CLOSED);

    // Subcase C: matching hash but wrong key_fingerprint fails before setting dh.g_a
    const forgedFp = controller.createCallInstance({isOutgoing: false, interlocutorUserId: 303});
    forgedFp.setPhoneCall({_: 'phoneCallRequested', id: 'drop-3', pFlags: {}});
    forgedFp.dh = {g_a_hash: new Uint8Array([10, 20, 30, 40]), b: new Uint8Array([1]), p: new Uint8Array([2])};
    vi.spyOn(forgedFp, 'stopPhoneCall').mockImplementation(() => {});
    vi.mocked(apiManagerProxy.invokeCrypto).mockResolvedValueOnce(new Uint8Array([10, 20, 30, 40]));

    rootScope.dispatchEvent('call_update', {
      _: 'phoneCall',
      id: 'drop-3',
      g_a_or_b: new Uint8Array([9, 9]),
      key_fingerprint: 'wrong-fp',
      pFlags: {}
    });
    await flushMicrotasks();
    expect(forgedFp.dh.g_a).toBeUndefined();
    expect(forgedFp.connectionState).toBe(CALL_STATE.CLOSED);
  });

  it('migrated to conference: closes 1:1 without discardCall and preserves one-shot snapshot', async() => {
    const discardCall = vi.fn(async() => true);
    restoreBackend = mockBackend({calls: {discardCall}});

    const audioAsset = makeAudioAsset();
    const controller = new CallsController();
    controller.construct({audioAsset});

    const call = controller.createCallInstance({isOutgoing: true, interlocutorUserId: 404});
    call.setPhoneCall({_: 'phoneCall', id: 'mig-1', pFlags: {}});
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
    restoreBackend = mockBackend({calls: {hangUp: hangUpRpc}});

    const audioAsset = makeAudioAsset();
    const controller = new GroupCallsController();
    controller.construct({audioAsset, createPttController: () => ({destroy: vi.fn(), isTalking: false})});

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
    controller.setCurrentGroupCall(instance);

    const setMutedSpy = vi.spyOn(instance, 'setMuted').mockImplementation(() => {});
    const states = [];
    instance.addEventListener('state', (s) => states.push(s));

    // Self participant arrives muted with can_self_unmute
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

    // Self participant unmutes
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

    // Local leave sends hangUp with audio SSRC
    await instance.hangUp(false);
    expect(closeConnectionAndStream).toHaveBeenCalledWith(true);
    expect(instance.state).toBe(GROUP_CALL_STATE.CLOSED);
    expect(hangUpRpc).toHaveBeenCalledWith('gc-join-1', 4242);
    expect(states).toContain(GROUP_CALL_STATE.CLOSED);
  });

  it('group call reconnect: SSRC recovery triggers onSsrcRecovery only when SFU drops local source', async() => {
    const checkGroupCall = vi.fn();
    restoreBackend = mockBackend({calls: {checkGroupCall}});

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
        sources: {audio: {source: -100}} // signed int32 -> 4294967196 unsigned
      }
    };

    // SFU still sees our SSRC -> no recovery
    checkGroupCall.mockResolvedValueOnce([-100]);
    await instance.checkSsrcRecovery();
    expect(checkGroupCall).toHaveBeenCalledWith('gc-reconn-1', [(-100) >>> 0]);
    expect(onSsrcRecovery).not.toHaveBeenCalled();

    // SFU lost our SSRC -> triggers onSsrcRecovery with missing unsigned SSRC
    checkGroupCall.mockResolvedValueOnce([]);
    await instance.checkSsrcRecovery();
    expect(onSsrcRecovery).toHaveBeenCalledWith([(-100) >>> 0]);

    instance.cleanup();
  });
});
