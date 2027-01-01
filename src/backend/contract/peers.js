import {defineDomainContract, peek, query, subscribe} from './declare';

export const peersContract = defineDomainContract({
  domain: 'peers',
  methods: {
    canManageDirectMessages: query({feature: 'monoforums', params: ['peerId'], returns: 'boolean'}),
    get: query({feature: 'core', params: ['peerId'], returns: 'Peer | undefined'}),
    peek: peek({feature: 'core', params: ['peerId'], returns: 'Peer | undefined'}),
    peekAll: peek({feature: 'core'}),
    resolveFromMessage: query({feature: 'core'}),
    subscribe: subscribe({feature: 'core'})
  }
});
