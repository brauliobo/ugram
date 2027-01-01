import {createManagerService} from '../transport';

export const historyBindings = Object.freeze({
  cancelImport: ['appExportManager', 'cancelImport'],
  importChat: ['appExportManager', 'importChat'],
  checkDestination: ['appExportManager', 'checkHistoryImportPeer', undefined, (result) => result.confirm_text],
  inspectImport: [
    'appExportManager', 'checkHistoryImport', undefined,
    ({title, pFlags}) => ({title, direct: !!pFlags.pm, group: !!pFlags.group})
  ],
  getMessageHistorySummary: ['appUgramManager', 'getMessageHistorySummary']
});

export function createHistoryService(context) {
  return createManagerService(historyBindings, context);
}
