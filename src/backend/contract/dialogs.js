import {defineDomainContract, command, peek, query, subscribe} from './declare';

export const dialogsContract = defineDomainContract({
  domain: 'dialogs',
  methods: {
    get: query({feature: 'core', params: ['{peerId, threadId?}'], returns: 'Dialog?'}),
    list: query({
      feature: 'core',
      params: ['{folderId?, query?, cursor?, limit?, unreadOnly?, cachedOnly?, skipMigrated?, keepPeerIds?}'],
      returns: 'DialogPage'
    }),
    getNext: query({feature: 'core'}),
    getPinnedOrder: query({feature: 'forums'}),
    peekAll: peek({feature: 'core'}),
    peek: peek({feature: 'core'}),
    subscribe: subscribe({feature: 'core'})
  }
});
