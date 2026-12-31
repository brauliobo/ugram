import {describe, expect, it} from 'vitest';
import {
  GROUP_CALL_MICROPHONE_BUTTON_STATE,
  GROUP_CALL_PARTICIPANT_MUTED_STATE,
  getGroupCallMicrophoneButtonState,
  getGroupCallParticipantMutedState,
  getGroupCallParticipantStatusKey
} from '@components/groupCall/model';

function participant(pFlags = {}, extra = {}) {
  return {_: 'groupCallParticipant', pFlags, ...extra};
}

describe('group call presentation model', () => {
  it('projects every participant mute state with precedence matching Telegram clients', () => {
    expect(getGroupCallParticipantMutedState(participant({muted_by_you: true}))).toBe(GROUP_CALL_PARTICIPANT_MUTED_STATE.MUTED_FOR_ME);
    expect(getGroupCallParticipantMutedState(participant({}, {raise_hand_rating: '1'}))).toBe(GROUP_CALL_PARTICIPANT_MUTED_STATE.HAND);
    expect(getGroupCallParticipantMutedState(participant({muted: true, can_self_unmute: true}))).toBe(GROUP_CALL_PARTICIPANT_MUTED_STATE.MUTED);
    expect(getGroupCallParticipantMutedState(participant({muted: true}))).toBe(GROUP_CALL_PARTICIPANT_MUTED_STATE.MUTED_BY_ADMIN);
    expect(getGroupCallParticipantMutedState(participant({}))).toBe(GROUP_CALL_PARTICIPANT_MUTED_STATE.UNMUTED);
  });

  it('projects microphone actions and participant status copy', () => {
    expect(getGroupCallMicrophoneButtonState(participant({muted: true}))).toBe(GROUP_CALL_MICROPHONE_BUTTON_STATE.HAND);
    expect(getGroupCallMicrophoneButtonState(participant({}))).toBe(GROUP_CALL_MICROPHONE_BUTTON_STATE.UNMUTED);
    expect(getGroupCallMicrophoneButtonState(participant({muted: true, can_self_unmute: true}))).toBe(GROUP_CALL_MICROPHONE_BUTTON_STATE.MUTED);
    expect(getGroupCallMicrophoneButtonState(participant({can_self_unmute: true}))).toBe(GROUP_CALL_MICROPHONE_BUTTON_STATE.UNMUTED);
    expect(getGroupCallParticipantStatusKey(participant({}, {raise_hand_rating: '1'}))).toBe('VoiceChat.Status.WantsSpeak');
  });
});
