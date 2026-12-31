import backend from '@backend';

export const isRemovedParticipant = (participant) => {
  return backend.model.participant.isBanned(participant);
};
