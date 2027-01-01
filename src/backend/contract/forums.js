import {defineDomainContract, command, peek, query} from './declare';

export const forumsContract = defineDomainContract({
  domain: 'forums',
  methods: {
    setEnabled: command({feature: 'forums'}),
    setViewAsMessages: command({feature: 'forums'}),
    getUnreadCount: query({feature: 'forums'}),
    peekTopic: peek({feature: 'forums'}),
    reviewSuggestedPost: command({feature: 'forums'}),
    createTopic: command({feature: 'forums'}),
    editTopic: command({feature: 'forums'}),
    reorderPinnedTopics: command({feature: 'forums'})
  }
});
