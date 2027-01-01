import {defineDomainContract, command, query} from './declare';

export const foldersContract = defineDomainContract({
  domain: 'folders',
  methods: {
    checkInvite: query({feature: 'dialogs.folders'}),
    deleteInvite: command({feature: 'dialogs.folders'}),
    editInvite: command({feature: 'dialogs.folders'}),
    exportInvite: command({feature: 'dialogs.folders'}),
    getUpdates: query({feature: 'dialogs.folders'}),
    list: query({feature: 'dialogs.folders'}),
    getInvites: query({feature: 'dialogs.folders'}),
    getState: query({feature: 'dialogs.folders'}),
    getUnreadCount: query({feature: 'dialogs.folders'}),
    getLeaveSuggestions: query({feature: 'dialogs.folders'}),
    getSuggested: query({feature: 'dialogs.folders'}),
    dismissUpdates: command({feature: 'dialogs.folders'}),
    isIdAvailable: query({feature: 'dialogs.folders'}),
    joinInvite: command({feature: 'dialogs.folders'}),
    joinUpdates: command({feature: 'dialogs.folders'}),
    leave: command({feature: 'dialogs.folders'}),
    markRead: command({feature: 'dialogs.folders'}),
    resolveMissingPeers: command({feature: 'dialogs.folders'}),
    update: command({feature: 'dialogs.folders'}),
    reorder: command({feature: 'dialogs.folders'}),
    movePeers: command({feature: 'dialogs.folders'})
  }
});
