export const historyContract = Object.freeze({
  domain: 'history',
  capability: 'localHistory',
  methods: Object.freeze([
    'clearAllPeerSavedHistory',
    'clearMessageDeletions',
    'clearMessageEdits',
    'clearPeerCachedMessages',
    'clearRecords',
    'getMessageHistory',
    'getMessageHistorySummary',
    'getPeerHistoryStats',
    'getPeerHistorySummaryMap',
    'getPreservedMessages',
    'hasMessageHistory',
    'isKeepFullChatHistory',
    'setKeepFullChatHistory'
  ])
});
