import {defineDomainContract, command, query, subscribe} from './declare';

export const threadsContract = defineDomainContract({
  domain: 'threads',
  methods: {
    getDiscussion: query({feature: 'messages.threads'}),
    getNextUnreadMention: command({feature: 'messages.threads'}),
    markMentionsRead: command({feature: 'messages.threads'}),
    subscribeReplies: subscribe({feature: 'messages.threads'})
  }
});
