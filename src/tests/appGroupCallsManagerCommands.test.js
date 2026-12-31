import {describe, expect, it, vi} from 'vitest';
import {AppGroupCallsManager} from '@appManagers/appGroupCallsManager';

function createManager({invokeSingle, invokeApi} = {}) {
  const manager = new AppGroupCallsManager();
  const events = [];
  manager.groupCalls = new Map([
    ['call-1', {_: 'groupCall', id: 'call-1', access_hash: 'hash-1', participants_count: 2}]
  ]);
  manager.participants = new Map();
  manager.nextOffsets = new Map();
  manager.rootScope = {
    dispatchEvent: vi.fn((name, payload) => {
      events.push({name, payload});
    })
  };
  manager.appPeersManager = {
    getInputPeerSelf: vi.fn(() => ({_: 'inputPeerSelf'})),
    getInputPeerById: vi.fn((peerId) => ({_: 'inputPeerUser', user_id: peerId, access_hash: '0'}))
  };
  manager.apiUpdatesManager = {
    processUpdateMessage: vi.fn()
  };
  manager.apiManager = {
    invokeApiSingle: vi.fn(invokeSingle || (async() => ({_: 'updates', updates: []}))),
    invokeApi: vi.fn(invokeApi || (async() => ({_: 'updates', updates: []})))
  };
  return {manager, events};
}

describe('AppGroupCallsManager participant & presentation commands', () => {
  it('editParticipant optimistically updates muted, raiseHand and video without mutating frozen entity, and supports undo', async() => {
    const {manager, events} = createManager();
    const selfParticipant = Object.freeze({
      _: 'groupCallParticipant',
      peer: Object.freeze({_: 'peerUser', user_id: 101}),
      source: 1001,
      pFlags: Object.freeze({self: true, muted: true, can_self_unmute: true})
    });
    manager.getCachedParticipants('call-1').set(101, selfParticipant);

    const selfVideo = {_: 'groupCallParticipantVideo', endpoint: '1', source_groups: []};
    await manager.editParticipant('call-1', selfParticipant, {
      muted: false,
      raiseHand: true,
      videoStopped: false,
      selfVideo
    });

    const updated = manager.getCachedParticipants('call-1').get(101);
    expect(updated).not.toBe(selfParticipant);
    expect(updated.pFlags.muted).toBeUndefined();
    expect(updated.raise_hand_rating).toBe('1');
    expect(updated.video).toEqual(selfVideo);
    expect(selfParticipant.pFlags.muted).toBe(true);
    expect(selfParticipant.raise_hand_rating).toBeUndefined();
    expect(events.at(-1)).toEqual({
      name: 'group_call_participant',
      payload: {groupCallId: 'call-1', participant: updated}
    });

    // Undo: mute back, lower hand, stop video
    await manager.editParticipant('call-1', updated, {
      muted: true,
      raiseHand: false,
      videoStopped: true
    });

    const undone = manager.getCachedParticipants('call-1').get(101);
    expect(undone.pFlags.muted).toBe(true);
    expect(undone.raise_hand_rating).toBeUndefined();
    expect(undone.video).toBeUndefined();
  });

  it('editParticipant rolls back cached participant and re-emits group_call_participant on RPC failure', async() => {
    const {manager, events} = createManager({
      invokeSingle: async() => {
        throw new Error('EDIT_FAILED');
      }
    });
    const selfParticipant = Object.freeze({
      _: 'groupCallParticipant',
      peer: Object.freeze({_: 'peerUser', user_id: 101}),
      source: 1001,
      pFlags: Object.freeze({self: true, muted: true, can_self_unmute: true})
    });
    manager.getCachedParticipants('call-1').set(101, selfParticipant);

    await expect(
      manager.editParticipant('call-1', selfParticipant, {muted: false, raiseHand: true})
    ).rejects.toThrow('EDIT_FAILED');

    const rolledBack = manager.getCachedParticipants('call-1').get(101);
    expect(rolledBack).toBe(selfParticipant);
    expect(rolledBack.pFlags.muted).toBe(true);
    expect(rolledBack.raise_hand_rating).toBeUndefined();
    expect(events).toHaveLength(2);
    expect(events[0].payload.participant.pFlags.muted).toBeUndefined();
    expect(events[1].payload.participant).toBe(selfParticipant);
  });

  it('leaveGroupCallPresentation optimistically clears presentation on success and rolls back on failure', async() => {
    const {manager, events} = createManager();
    const selfParticipant = Object.freeze({
      _: 'groupCallParticipant',
      peer: Object.freeze({_: 'peerUser', user_id: 202}),
      source: 2002,
      presentation: Object.freeze({endpoint: 'p', source_groups: []}),
      pFlags: Object.freeze({self: true, can_self_unmute: true})
    });
    manager.getCachedParticipants('call-1').set(202, selfParticipant);

    await manager.leaveGroupCallPresentation('call-1');

    const afterLeave = manager.getCachedParticipants('call-1').get(202);
    expect(afterLeave).not.toBe(selfParticipant);
    expect(afterLeave.presentation).toBeUndefined();
    expect(selfParticipant.presentation).toBeDefined();
    expect(events).toEqual([{
      name: 'group_call_participant',
      payload: {groupCallId: 'call-1', participant: afterLeave}
    }]);

    // Now test failure with rollback:
    const failing = createManager({
      invokeApi: async() => {
        throw new Error('LEAVE_PRESENTATION_FAILED');
      }
    });
    failing.manager.getCachedParticipants('call-1').set(202, selfParticipant);

    await expect(failing.manager.leaveGroupCallPresentation('call-1')).rejects.toThrow('LEAVE_PRESENTATION_FAILED');

    expect(failing.manager.getCachedParticipants('call-1').get(202)).toBe(selfParticipant);
    expect(failing.events).toHaveLength(2);
    expect(failing.events[0].payload.participant.presentation).toBeUndefined();
    expect(failing.events[1].payload.participant).toBe(selfParticipant);
  });
});
