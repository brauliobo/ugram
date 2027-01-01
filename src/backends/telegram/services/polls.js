import {createManagerService} from '../transport';

export const pollsBindings = Object.freeze({
  addPollAnswer: ['appPollsManager', 'addPollAnswer', ({message, text, media}) => [message, text, media]],
  getPoll: ['appPollsManager', 'getPoll'],
  getPollVoteRestriction: ['appPollsManager', 'getPollVoteRestriction'],
  getRandomIdByUploadingFileName: ['appPollsManager', 'getRandomIdByUploadingFileName'],
  getUploadingFileNamesForPoll: ['appPollsManager', 'getUploadingFileNamesForPoll'],
  getVotes: ['appPollsManager', 'getVotes', ({message, option, offset, limit}) => [message, option, offset, limit], (res) => res && ({count: res.count, votes: res.votes, nextOffset: res.next_offset})],
  sendPollMessage: ['appPollsManager', 'sendPollMessage'],
  sendVote: ['appPollsManager', 'sendVote'],
  setPollVoteRestriction: ['appPollsManager', 'setPollVoteRestriction'],
  stopPoll: ['appPollsManager', 'stopPoll']
});

export function createPollsService(context) {
  return createManagerService(pollsBindings, context);
}
