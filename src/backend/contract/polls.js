export const pollsContract = Object.freeze({
  domain: 'polls',
  capability: 'polls',
  methods: Object.freeze([
    'addPollAnswer',
    'getPoll',
    'getPollVoteRestriction',
    'getRandomIdByUploadingFileName',
    'getUploadingFileNamesForPoll',
    'getVotes',
    'sendPollMessage',
    'sendVote',
    'setPollVoteRestriction',
    'stopPoll'
  ])
});
