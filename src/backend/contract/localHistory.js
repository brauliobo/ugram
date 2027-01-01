import {defineDomainContract, command, query} from './declare';

export const localHistoryContract = defineDomainContract({
  domain: 'localHistory',
  methods: {
    clearPeer: command({feature: 'localHistory'}),
    clearDeletions: command({feature: 'localHistory'}),
    clearEdits: command({feature: 'localHistory'}),
    clearCachedMessages: command({feature: 'localHistory'}),
    clearAll: command({feature: 'localHistory'}),
    getMessageHistory: query({feature: 'localHistory'}),
    getPeerStats: query({feature: 'localHistory'}),
    getPeerSummaryMap: query({feature: 'localHistory'}),
    getPreservedMessages: query({feature: 'localHistory'}),
    hasMessageHistory: query({feature: 'localHistory'}),
    isKeepFull: query({feature: 'localHistory'}),
    setKeepFull: command({feature: 'localHistory'})
  }
});
