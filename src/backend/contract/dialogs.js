import {defineDomainContract, command, peek, query, subscribe} from './declare';

export const dialogsContract = defineDomainContract({
  domain: 'dialogs',
  methods: {
    canManageTopic: query({feature: 'core'}),
    createDialogFilter: command({feature: 'dialogs.folders'}),
    getAnyDialog: query({feature: 'core'}),
    getCachedDialogs: query({feature: 'core'}),
    getDialogIndex: query({feature: 'core'}),
    getDialogIndexKeyByFilterId: query({feature: 'core'}),
    getDialogOnly: query({feature: 'core'}),
    getDialogs: query({feature: 'core'}),
    getFilter: query({feature: 'dialogs.folders'}),
    getFolderDialogs: query({feature: 'core'}),
    getForumTopic: query({feature: 'forums'}),
    getForumTopicById: query({feature: 'forums'}),
    getForumTopicOrReload: query({feature: 'forums'}),
    getNext: query({feature: 'dialogs.pin'}),
    getPinnedOrder: query({feature: 'dialogs.pin'}),
    getUnreadDialogs: query({feature: 'core'}),
    indexMyDialog: query({feature: 'core'}),
    isDialogPinned: query({feature: 'core'}),
    isDialogsLoaded: query({feature: 'core'}),
    peekAll: peek({feature: 'core'}),
    peek: peek({feature: 'core'}),
    peekDialogLists: peek({feature: 'core'}),
    searchFolderDialogs: query({feature: 'core'}),
    subscribeDialogLists: subscribe({feature: 'core'}),
    subscribe: subscribe({feature: 'core'})
  }
});
