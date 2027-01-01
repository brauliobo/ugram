import {defineDomainContract, command, peek, query, subscribe} from './declare';

export const dialogsContract = defineDomainContract({
  domain: 'dialogs',
  methods: {
    movePin: command({feature: 'dialogs.reorder', params: ['{folderId, peerId, offset}']}),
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
    setMute: command({feature: 'core', params: ['{peerId, muted, muteUntil?, threadId?}']}),
    setPinned: command({feature: 'dialogs.pin', params: ['{peerId, pinned, folderId?, threadId?}']}),
    setUnreadMark: command({feature: 'dialogs.unreadMark', params: ['{peerId, unread, monoforumThreadId?}']}),
    subscribe: subscribe({feature: 'core'})
  }
});
