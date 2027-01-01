import {defineDomainContract, query} from './declare';

export const statisticsContract = defineDomainContract({
  domain: 'statistics',
  methods: {
    getBroadcastStats: query({feature: 'statistics'}),
    getMegagroupStats: query({feature: 'statistics'}),
    getPublicForwards: query({feature: 'statistics'}),
    getMessageStats: query({feature: 'statistics'}),
    getPollStats: query({feature: 'statistics'}),
    getStoryForwards: query({feature: 'statistics'}),
    getStoryStats: query({feature: 'statistics'}),
    loadAsyncGraph: query({feature: 'statistics'})
  }
});
