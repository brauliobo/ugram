import {createManagerService} from '../transport';

export const historyBindings = Object.freeze({
  clearAllPeerSavedHistory: ['appUgramManager', 'clearAllPeerSavedHistory'],
  clearMessageDeletions: ['appUgramManager', 'clearMessageDeletions'],
  clearMessageEdits: ['appUgramManager', 'clearMessageEdits'],
  clearPeerCachedMessages: ['appUgramManager', 'clearPeerCachedMessages'],
  clearRecords: ['appUgramManager', 'clearRecords'],
  getMessageHistory: ['appUgramManager', 'getMessageHistory'],
  getMessageHistorySummary: ['appUgramManager', 'getMessageHistorySummary'],
  getPeerHistoryStats: ['appUgramManager', 'getPeerHistoryStats'],
  getPeerHistorySummaryMap: ['appUgramManager', 'getPeerHistorySummaryMap'],
  getPreservedMessages: ['appUgramManager', 'getPreservedMessages'],
  hasMessageHistory: ['appUgramManager', 'hasMessageHistory'],
  isKeepFullChatHistory: ['appUgramManager', 'isKeepFullChatHistory'],
  setKeepFullChatHistory: ['appUgramManager', 'setKeepFullChatHistory']
});

export function createHistoryService(context) {
  return createManagerService(historyBindings, context);
}
