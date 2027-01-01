import {defineDomainContract, command, query} from './declare';

export const contactsContract = defineDomainContract({
  domain: 'contacts',
  methods: {
    getMentions: query({feature: 'contacts'}),
    add: command({feature: 'contacts'}),
    clearRecentSearch: command({feature: 'contacts'}),
    exportToken: command({feature: 'contacts'}),
    getCommonChats: query({feature: 'contacts'}),
    getTopPeers: query({feature: 'contacts'}),
    import: command({feature: 'contacts'}),
    list: query({feature: 'contacts'}),
    listIds: query({feature: 'contacts'}),
    pushRecentSearch: command({feature: 'contacts'}),
    remove: command({feature: 'contacts'}),
    resolvePhone: query({feature: 'contacts'}),
    search: query({feature: 'contacts'})
  }
});
