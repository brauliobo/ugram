import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {mockBackend} from '@/tests/helpers/mockBackend';
import rootScope from '@lib/rootScope';
import CALL_STATE from '@lib/calls/callState';
import GROUP_CALL_STATE from '@lib/calls/groupCallState';
import {CallsController} from '@lib/calls/callsController';
import {GroupCallsController} from '@lib/calls/groupCallsController';
import GroupCallInstance from '@lib/calls/groupCallInstance';
import {RtmpCallsController} from '@lib/calls/rtmpCallsController';
import {registerCallDevicePreferencesPort} from '@lib/calls/ports';
import {
  createRtmpJoinPayload,
  extractBlocksFromUpdates,
  findInputGroupCallFromUpdates,
  generateSelfVideo,
  isDirectGroupCallInput,
  validateConferenceCallInput
} from '@lib/calls/groupCallSignaling';
import {createWaitingPhoneCall, isMigrateConferenceDiscardReason} from '@lib/calls/callInstance/signaling';

vi.mock('@environment/callSupport', () => ({default: true}));
vi.mock('@environment/conferenceCallSupport', () => ({default: true}));
vi.mock('@lib/apiManagerProxy', () => ({
  default: {
    invokeCrypto: vi.fn(async() => new Uint8Array([1, 2, 3])),
    serviceMessagePort: {
      addEventListener: vi.fn(),
      invokeVoid: vi.fn()
    }
  }
}));

describe('lib/calls split: signaling helpers and controller state transitions', () => {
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

  it('groupCallSignaling classifies and extracts Telegram conference updates', () => {
    expect(isDirectGroupCallInput({_: 'inputGroupCall', id: '1', access_hash: '2'})).toBe(true);
    expect(isDirectGroupCallInput({_: 'inputGroupCallSlug', slug: 'abc'})).toBe(false);
    expect(isDirectGroupCallInput(undefined)).toBe(false);

    expect(() => validateConferenceCallInput({_: 'inputGroupCall', id: '1', access_hash: '2'})).not.toThrow();
    expect(() => validateConferenceCallInput({_: 'inputGroupCallSlug', slug: 'abc'})).not.toThrow();
    expect(() => validateConferenceCallInput({_: 'inputGroupCallInviteMessage', msg_id: 9})).not.toThrow();
    expect(() => validateConferenceCallInput({_: 'inputGroupCallBogus'})).toThrow(/unsupported call ref kind inputGroupCallBogus/);

    const block = new Uint8Array([7, 8]);
    expect(extractBlocksFromUpdates({
      _: 'updates',
      updates: [{_: 'updateGroupCallChainBlocks', blocks: [block]}]
    })).toEqual([block]);
    expect(extractBlocksFromUpdates({_: 'updatesTooLong'})).toEqual([]);

    expect(findInputGroupCallFromUpdates({
      _: 'updatesCombined',
      updates: [{_: 'updateGroupCall', call: {_: 'groupCall', id: '10', access_hash: '20'}}]
    })).toEqual({_: 'inputGroupCall', id: '10', access_hash: '20'});
    expect(findInputGroupCallFromUpdates({
      _: 'updates',
      updates: [{_: 'updateGroupCall', call: {_: 'groupCallDiscarded', id: '10', access_hash: '20'}}]
    })).toBeUndefined();

    expect(generateSelfVideo({sourceGroups: [{sources: [1, 2]}]}, 99)).toEqual({
      _: 'groupCallParticipantVideo',
      pFlags: {},
      endpoint: '',
      source_groups: [{sources: [1, 2]}],
      audio_source: 99
    });
    expect(generateSelfVideo(undefined)).toBeUndefined();

    const rtmpPayload = createRtmpJoinPayload(1234);
    expect(rtmpPayload._).toBe('dataJSON');
    expect(JSON.parse(rtmpPayload.data).ssrc).toBe(1234);
  });

  it('callInstance/signaling builds waiting phoneCall and detects conference migration discard reason', () => {
    const waiting = createWaitingPhoneCall({
      id: -1,
      adminId: 0,
      participantId: 42,
      date: 1700000000,
      protocol: {_: 'phoneCallProtocol'},
      isVideo: true
    });
    expect(waiting).toEqual({
      _: 'phoneCallWaiting',
      access_hash: '',
      admin_id: 0,
      date: 1700000000,
      id: -1,
      participant_id: 42,
      protocol: {_: 'phoneCallProtocol'},
      pFlags: {video: true}
    });
    expect(isMigrateConferenceDiscardReason({_: 'phoneCallDiscardReasonMigrateConferenceCall'})).toBe(true);
    expect(isMigrateConferenceDiscardReason({_: 'phoneCallDiscardReasonHangup'})).toBe(false);
    expect(isMigrateConferenceDiscardReason(undefined)).toBe(false);
  });

  it('CallsController constructs without managers and transitions incoming requested -> discarded', async() => {
    const receivedCall = vi.fn(async() => true);
    const saveCallDebug = vi.fn(async() => true);
    restoreBackend = mockBackend({
      calls: {
        receivedCall,
        saveCallDebug,
        discardCall: vi.fn(async() => true)
      }
    });
    const audioAsset = {
      play: vi.fn(),
      playIfDifferent: vi.fn(),
      stop: vi.fn()
    };
    const controller = new CallsController();
    controller.construct({audioAsset});

    const requested = {
      _: 'phoneCallRequested',
      id: 'call-1',
      admin_id: 777,
      pFlags: {}
    };
    rootScope.dispatchEvent('call_update', requested);

    const instance = controller.instances.get('call-1');
    expect(instance).toBeDefined();
    expect(instance.interlocutorUserId).toBe(777);
    expect(instance.connectionState).toBe(CALL_STATE.PENDING);
    expect(receivedCall).toHaveBeenCalledWith('call-1');

    instance.getDebugInfo = () => 'debug-log';
    const hangUpSpy = vi.spyOn(instance, 'hangUp').mockImplementation(() => {});
    rootScope.dispatchEvent('call_update', {
      _: 'phoneCallDiscarded',
      id: 'call-1',
      reason: {_: 'phoneCallDiscardReasonBusy'},
      pFlags: {need_debug: true}
    });

    expect(saveCallDebug).toHaveBeenCalledWith('call-1', 'debug-log');
    expect(hangUpSpy).toHaveBeenCalledWith({_: 'phoneCallDiscardReasonBusy'}, true);
  });

  it('GroupCallInstance derives state from backend.model.call predicates', () => {
    const createPttController = () => ({destroy: vi.fn(), isTalking: false});
    const instance = new GroupCallInstance({
      id: 'gc-1',
      chatId: 100,
      createPttController
    });
    instance.connections = {main: {connection: {iceConnectionState: 'checking'}, streamManager: {stop: vi.fn()}}};
    expect(instance.state).toBe(GROUP_CALL_STATE.CONNECTING);

    instance.connections.main.connection.iceConnectionState = 'connected';
    instance.participant = undefined;
    expect(instance.state).toBe(GROUP_CALL_STATE.MUTED);

    instance.participant = {_: 'groupCallParticipant', pFlags: {muted: true}};
    expect(instance.state).toBe(GROUP_CALL_STATE.MUTED_BY_ADMIN);

    instance.participant = {_: 'groupCallParticipant', pFlags: {can_self_unmute: true, muted: true}};
    expect(instance.state).toBe(GROUP_CALL_STATE.MUTED);

    instance.participant = {_: 'groupCallParticipant', pFlags: {can_self_unmute: true}};
    expect(instance.state).toBe(GROUP_CALL_STATE.UNMUTED);

    instance.connections.main.connection.iceConnectionState = 'closed';
    expect(instance.state).toBe(GROUP_CALL_STATE.CLOSED);
    instance.cleanup();
  });

  it('GroupCallsController constructs without managers and handles groupCallDiscarded update', () => {
    const audioAsset = {
      play: vi.fn(),
      playWithTimeout: vi.fn(),
      stop: vi.fn(),
      cancelDelayedPlay: vi.fn(),
      createAudio: vi.fn()
    };
    const controller = new GroupCallsController();
    controller.construct({audioAsset, createPttController: () => ({destroy: vi.fn(), isTalking: false})});

    const hangUp = vi.fn();
    controller.currentGroupCall = {id: 'gc-42', hangUp};
    rootScope.dispatchEvent('group_call_update', {_: 'groupCallDiscarded', id: 'gc-42'});
    expect(hangUp).toHaveBeenCalledWith(false, false, true);
  });

  it('RtmpCallsController constructs without managers and clears currentCall on groupCallDiscarded', () => {
    const controller = new RtmpCallsController();
    controller.construct();

    const cleanup = vi.fn();
    const changed = vi.fn();
    controller.addEventListener('currentCallChanged', changed);
    controller._currentCall = {call: {id: 'rtmp-1'}, cleanup};

    rootScope.dispatchEvent('group_call_update', {_: 'groupCallDiscarded', id: 'rtmp-1'});
    expect(controller.currentCall).toBeUndefined();
    expect(cleanup).toHaveBeenCalledOnce();
    expect(changed).toHaveBeenCalledWith(undefined);
  });
});
