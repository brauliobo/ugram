import {command, defineDomainContract, query} from './declare';

export const historyContract = defineDomainContract({
  domain: 'history',
  methods: {
    cancelImport: command({feature: 'history.import', params: ['taskId']}),
    importChat: command({feature: 'history.import', params: ['{peerId, transcript, attachments, taskId}']}),
    checkDestination: query({feature: 'history.import', params: ['peerId'], returns: 'string'}),
    inspectImport: query({feature: 'history.import', params: ['header'], returns: '{title?, direct, group}'}),
    getMessageHistorySummary: query({feature: 'localHistory'})
  }
});
