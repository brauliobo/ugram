import backend from '@backend';

export const GROUP_CALL_PARTICIPANT_MUTED_STATE = Object.freeze({
  HAND: 'hand',
  MUTED: 'muted',
  MUTED_BY_ADMIN: 'muted-by-admin',
  MUTED_FOR_ME: 'muted-for-me',
  UNMUTED: 'unmuted'
});

export const GROUP_CALL_MICROPHONE_BUTTON_STATE = Object.freeze({
  HAND: 'hand',
  MUTED: 'muted',
  UNMUTED: 'unmuted'
});

export function getGroupCallParticipantMutedState(participant) {
  if(backend.model.call.isParticipantMutedByYou(participant)) return GROUP_CALL_PARTICIPANT_MUTED_STATE.MUTED_FOR_ME;
  if(backend.model.call.isHandRaised(participant)) return GROUP_CALL_PARTICIPANT_MUTED_STATE.HAND;
  if(backend.model.call.isParticipantMuted(participant)) {
    return backend.model.call.canParticipantSelfUnmute(participant) ?
      GROUP_CALL_PARTICIPANT_MUTED_STATE.MUTED :
      GROUP_CALL_PARTICIPANT_MUTED_STATE.MUTED_BY_ADMIN;
  }
  return GROUP_CALL_PARTICIPANT_MUTED_STATE.UNMUTED;
}

export function getGroupCallMicrophoneButtonState(participant) {
  if(!backend.model.call.canParticipantSelfUnmute(participant)) return GROUP_CALL_MICROPHONE_BUTTON_STATE.HAND;
  return backend.model.call.isParticipantMuted(participant) ? GROUP_CALL_MICROPHONE_BUTTON_STATE.MUTED : GROUP_CALL_MICROPHONE_BUTTON_STATE.UNMUTED;
}

export function getGroupCallParticipantStatusKey(participant) {
  switch(getGroupCallParticipantMutedState(participant)) {
    case GROUP_CALL_PARTICIPANT_MUTED_STATE.MUTED_FOR_ME:
      return 'VoiceChat.Status.MutedForYou';
    case GROUP_CALL_PARTICIPANT_MUTED_STATE.UNMUTED:
      return 'VoiceChat.Status.Speaking';
    case GROUP_CALL_PARTICIPANT_MUTED_STATE.HAND:
      return 'VoiceChat.Status.WantsSpeak';
    default:
      return 'VoiceChat.Status.Listening';
  }
}
