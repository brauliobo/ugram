import {defineDomainContract, command, query} from './declare';

export const historyContract = defineDomainContract({
  domain: 'history',
  methods: {
    clearAllPeerSavedHistory: command({feature: 'localHistory'}),
    clearMessageDeletions: command({feature: 'localHistory'}),
    clearMessageEdits: command({feature: 'localHistory'}),
    clearPeerCachedMessages: command({feature: 'localHistory'}),
    clearRecords: command({feature: 'localHistory'}),
    getMessageHistory: query({feature: 'localHistory'}),
    getMessageHistorySummary: query({feature: 'localHistory'}),
    getPeerHistoryStats: query({feature: 'localHistory'}),
    getPeerHistorySummaryMap: query({feature: 'localHistory'}),
    getPreservedMessages: query({feature: 'localHistory'}),
    hasMessageHistory: query({feature: 'localHistory'}),
    isKeepFullChatHistory: query({feature: 'localHistory'}),
    setKeepFullChatHistory: command({feature: 'localHistory'})
  }
});
