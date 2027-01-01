import {defineDomainContract, command, query} from './declare';

export const draftsContract = defineDomainContract({
  domain: 'drafts',
  methods: {
    set: command({feature: 'messages.drafts', params: ['{peerId, threadId?, monoforumThreadId?, draft?, text?, entities?}']}),
    clearAll: command({feature: 'messages.drafts'}),
    get: query({feature: 'messages.drafts'})
  }
});
