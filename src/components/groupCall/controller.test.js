import {describe, expect, it, vi} from 'vitest';
import GROUP_CALL_STATE from '@lib/calls/groupCallState';
import {createGroupCallController} from '@components/groupCall/controller';
import {BACKEND_EVENTS} from '@backend';

function createEventSource() {
  const listeners = new Map();
  return {
    addEventListener: vi.fn((name, callback) => listeners.set(name, callback)),
    removeEventListener: vi.fn((name) => listeners.delete(name)),
    listeners
  };
}

function createInstance() {
  const listeners = new Map();
  const self = {
    _: 'groupCallParticipant',
    date: 3,
    peer: {_: 'peerUser', user_id: {toPeerId: () => 1}},
    pFlags: {can_self_unmute: true, muted: true, self: true}
  };
  return {
    addEventListener: vi.fn((name, callback) => listeners.set(name, callback)),
    changeRaiseHand: vi.fn(),
    chatId: 10,
    e2e: false,
    getVideoElementFromParticipantByType: vi.fn(),
    groupCall: {participants_count: 1, title: 'Design room'},
    id: 42,
    isSharingScreen: false,
    isSharingVideo: false,
    participant: self,
    participants: Promise.resolve(new Map([[1, self]])),
    pinSource: vi.fn(),
    pinnedSource: undefined,
    removeEventListener: vi.fn((name) => listeners.delete(name)),
    state: GROUP_CALL_STATE.MUTED,
    toggleMuted: vi.fn(),
    toggleScreenSharing: vi.fn(),
    toggleVideoSharing: vi.fn(),
    unpinAll: vi.fn(),
    listeners
  };
}

describe('group call controller', () => {
  it('loads participants, updates by matching call id, and cleans all subscriptions', async() => {
    const instance = createInstance();
    const eventSource = createEventSource();
    const onChange = vi.fn();
    const managers = {appPeersManager: {getPeer: vi.fn(async() => ({_: 'user', first_name: 'Me'}))}};
    const controller = createGroupCallController({eventSource, instance, managers, onChange});

    controller.start();
    await Promise.resolve();
    await Promise.resolve();
    expect(controller.getSnapshot()).toMatchObject({participantCount: 1, title: 'Design room'});
    expect(controller.getSnapshot().participants).toHaveLength(1);

    eventSource.listeners.get(BACKEND_EVENTS.GROUP_CALL_PARTICIPANT)({
      groupCallId: '42',
      participant: {_: 'groupCallParticipant', date: 4, peer: {_: 'peerUser', user_id: {toPeerId: () => 2}}, pFlags: {}}
    });
    await Promise.resolve();
    expect(controller.getSnapshot().participants).toHaveLength(2);

    controller.toggleMute();
    controller.toggleVideo();
    controller.toggleScreen();
    controller.dispose();
    expect(instance.toggleMuted).toHaveBeenCalledOnce();
    expect(instance.toggleVideoSharing).toHaveBeenCalledOnce();
    expect(instance.toggleScreenSharing).toHaveBeenCalledOnce();
    expect(instance.removeEventListener).toHaveBeenCalledTimes(2);
    expect(eventSource.removeEventListener).toHaveBeenCalledTimes(2);
  });

  it('raises a hand instead of unmuting when an admin disallows self-unmute', () => {
    const instance = createInstance();
    instance.participant.pFlags.can_self_unmute = false;
    const controller = createGroupCallController({
      eventSource: createEventSource(),
      instance,
      managers: {appPeersManager: {getPeer: vi.fn()}},
      onChange: vi.fn()
    });
    controller.toggleMute();
    expect(instance.changeRaiseHand).toHaveBeenCalledWith(true);
    expect(instance.toggleMuted).not.toHaveBeenCalled();
  });
});
