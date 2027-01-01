import {createManagerService} from '../transport';

export const localHistoryBindings = Object.freeze({
  clearPeer: ['appUgramManager', 'clearAllPeerSavedHistory'],
  clearDeletions: ['appUgramManager', 'clearMessageDeletions'],
  clearEdits: ['appUgramManager', 'clearMessageEdits'],
  clearCachedMessages: ['appUgramManager', 'clearPeerCachedMessages'],
  clearAll: ['appUgramManager', 'clearRecords'],
  getMessageHistory: ['appUgramManager', 'getMessageHistory'],
  getPeerStats: ['appUgramManager', 'getPeerHistoryStats'],
  getPeerSummaryMap: ['appUgramManager', 'getPeerHistorySummaryMap'],
  getPreservedMessages: ['appUgramManager', 'getPreservedMessages'],
  hasMessageHistory: ['appUgramManager', 'hasMessageHistory'],
  isKeepFull: ['appUgramManager', 'isKeepFullChatHistory'],
  setKeepFull: ['appUgramManager', 'setKeepFullChatHistory']
});

export function createLocalHistoryService(context) {
  return createManagerService(localHistoryBindings, context);
}
