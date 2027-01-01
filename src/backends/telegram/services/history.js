import {createManagerService} from '../transport';

export const historyBindings = Object.freeze({
  getMessageHistorySummary: ['appUgramManager', 'getMessageHistorySummary']
});

export function createHistoryService(context) {
  return createManagerService(historyBindings, context);
}
