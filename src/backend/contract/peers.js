import {defineDomainContract, peek, query, subscribe} from './declare';

export const peersContract = defineDomainContract({
  domain: 'peers',
  methods: {
    get: query({feature: 'core'}),
    peek: peek({feature: 'core'}),
    peekAll: peek({feature: 'core'}),
    resolveFromMessage: query({feature: 'core'}),
    subscribe: subscribe({feature: 'core'})
  }
});
