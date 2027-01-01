import {defineDomainContract, query} from './declare';

export const historyContract = defineDomainContract({
  domain: 'history',
  methods: {
    getMessageHistorySummary: query({feature: 'localHistory'})
  }
});
