import {defineDomainContract, peek, query, subscribe} from './declare';

export const peersContract = defineDomainContract({
  domain: 'peers',
  methods: {
    get: query({feature: 'core'}),
    getPeer: query({feature: 'core'}),
    getPeerString: query({feature: 'core'}),
    getStarsAmount: query({feature: 'payments.stars'}),
    peek: peek({feature: 'core'}),
    peekAll: peek({feature: 'core'}),
    peekPeer: peek({feature: 'core'}),
    resolveFromMessage: query({feature: 'core'}),
    resolveOutputPeer: query({feature: 'core'}),
    resolvePeerRef: query({feature: 'core'}),
    subscribe: subscribe({feature: 'core'})
  }
});
