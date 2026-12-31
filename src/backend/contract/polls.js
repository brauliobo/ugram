import {defineDomainContract, command, query} from './declare';

export const pollsContract = defineDomainContract({
  domain: 'polls',
  methods: {
    addPollAnswer: command({feature: 'polls'}),
    getPoll: query({feature: 'polls'}),
    getPollVoteRestriction: query({feature: 'polls'}),
    getRandomIdByUploadingFileName: query({feature: 'polls'}),
    getUploadingFileNamesForPoll: query({feature: 'polls'}),
    getVotes: query({feature: 'polls'}),
    sendPollMessage: command({feature: 'polls'}),
    sendVote: command({feature: 'polls'}),
    setPollVoteRestriction: command({feature: 'polls'}),
    stopPoll: command({feature: 'polls'})
  }
});
