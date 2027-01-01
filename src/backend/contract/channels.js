import {defineDomainContract, command, query} from './declare';

export const channelsContract = defineDomainContract({
  domain: 'channels',
  methods: {
    getAdsEnabled: query({feature: 'channels.sponsoredMessages'}),
    setAdsEnabled: command({feature: 'channels.sponsoredMessages'}),
    convertToBroadcastGroup: command({feature: 'chats.channels'}),
    create: command({feature: 'chats.channels'}),
    getRecommendations: query({feature: 'chats.channels'}),
    getDiscussionCandidates: query({feature: 'chats.channels'}),
    getInactive: query({feature: 'chats.channels'}),
    getSendAsPeers: query({feature: 'chats.channels'}),
    getSponsoredPeers: query({feature: 'chats.channels'}),
    join: command({feature: 'chats.channels'}),
    makePrivate: command({feature: 'chats.channels'}),
    setDiscussionGroup: command({feature: 'chats.channels'}),
    setDefaultSendAs: command({feature: 'chats.channels'})
  }
});
