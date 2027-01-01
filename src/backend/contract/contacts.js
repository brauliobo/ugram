import {defineDomainContract, command, query} from './declare';

export const contactsContract = defineDomainContract({
  domain: 'contacts',
  methods: {
    getCloseFriends: query({feature: 'stories', returns: 'PeerId[]'}),
    setCloseFriends: command({feature: 'stories', params: ['peerIds']}),
    sharePhone: command({feature: 'contacts', params: ['peerId']}),
    resolveToken: query({feature: 'contacts', params: ['token'], returns: 'PeerId'}),
    getMentions: query({feature: 'contacts'}),
    add: command({feature: 'contacts'}),
    clearRecentSearch: command({feature: 'contacts'}),
    exportToken: command({feature: 'contacts'}),
    getCommonChats: query({
      feature: 'contacts',
      params: ['{peerId, cursor?, limit}'],
      returns: '{items: PeerId[], total, nextCursor?, isEnd}'
    }),
    getSuggestionsEnabled: query({feature: 'contacts'}),
    setSuggestionsEnabled: command({feature: 'contacts', params: ['enabled']}),
    removeSuggestion: command({feature: 'contacts', params: ['peerId']}),
    getSyncedCount: query({feature: 'contacts'}),
    deleteSynced: command({feature: 'contacts'}),
    getTopPeers: query({feature: 'contacts', params: ['category: TopPeerCategory'], returns: '{id: PeerId, rating: number}[]'}),
    import: command({feature: 'contacts'}),
    list: query({feature: 'contacts'}),
    listIds: query({feature: 'contacts'}),
    pushRecentSearch: command({feature: 'contacts'}),
    remove: command({feature: 'contacts'}),
    resolvePhone: query({feature: 'contacts'}),
    search: query({feature: 'contacts'})
  }
});
