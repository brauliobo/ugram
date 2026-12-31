import {createManagerService} from '../transport';

export const pollsBindings = Object.freeze({
  addPollAnswer: ['appPollsManager', 'addPollAnswer'],
  getPoll: ['appPollsManager', 'getPoll'],
  getPollVoteRestriction: ['appPollsManager', 'getPollVoteRestriction'],
  getRandomIdByUploadingFileName: ['appPollsManager', 'getRandomIdByUploadingFileName'],
  getUploadingFileNamesForPoll: ['appPollsManager', 'getUploadingFileNamesForPoll'],
  getVotes: ['appPollsManager', 'getVotes'],
  sendPollMessage: ['appPollsManager', 'sendPollMessage'],
  sendVote: ['appPollsManager', 'sendVote'],
  setPollVoteRestriction: ['appPollsManager', 'setPollVoteRestriction'],
  stopPoll: ['appPollsManager', 'stopPoll']
});

export function createPollsService(context) {
  return createManagerService(pollsBindings, context);
}
