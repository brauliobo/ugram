import {defineDomainContract, command, peek, query, subscribe} from './declare';

export const dialogsContract = defineDomainContract({
  domain: 'dialogs',
  methods: {
    canManageTopic: query({feature: 'forums'}),
    createDialogFilter: command({feature: 'dialogs.folders'}),
    getAnyDialog: query({feature: 'core'}),
    getCachedDialogs: query({feature: 'core'}),
    getDialogIndex: query({feature: 'core'}),
    getDialogIndexKeyByFilterId: query({feature: 'dialogs.folders'}),
    getDialogOnly: query({feature: 'core'}),
    getDialogs: query({feature: 'core'}),
    getFilter: query({feature: 'dialogs.folders'}),
    getFolderDialogs: query({feature: 'core'}),
    getForumTopic: query({feature: 'forums'}),
    getForumTopicById: query({feature: 'forums'}),
    getForumTopicOrReload: query({feature: 'forums'}),
    getNext: query({feature: 'core'}),
    getPinnedOrder: query({feature: 'forums'}),
    getUnreadDialogs: query({feature: 'core'}),
    indexMyDialog: query({feature: 'messages.search'}),
    isDialogPinned: query({feature: 'core'}),
    isDialogsLoaded: query({feature: 'core'}),
    peekAll: peek({feature: 'core'}),
    peek: peek({feature: 'core'}),
    searchFolderDialogs: query({feature: 'dialogs.folders'}),
    subscribe: subscribe({feature: 'core'})
  }
});
