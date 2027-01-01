import {defineDomainContract, peek, query, subscribe} from './declare';

export const peersContract = defineDomainContract({
  domain: 'peers',
  methods: {
    canManageDirectMessages: query({feature: 'core'}),
    canPinMessage: query({feature: 'core'}),
    get: query({feature: 'core'}),
    resolveFromMessage: query({feature: 'core'}),
    getDeleteButtonText: query({feature: 'core'}),
    getDialogType: query({feature: 'core'}),
    getPeer: query({feature: 'core'}),
    getPeerId: query({feature: 'core'}),
    getPeerPhoto: query({feature: 'core'}),
    getPeerString: query({feature: 'core'}),
    getPeerUsername: query({feature: 'core'}),
    getStarsAmount: query({feature: 'payments.stars'}),
    isAnyGroup: query({feature: 'core'}),
    isBot: query({feature: 'core'}),
    isBotforum: query({feature: 'core'}),
    isBroadcast: query({feature: 'core'}),
    isBroadcastGroup: query({feature: 'core'}),
    isChannel: query({feature: 'core'}),
    isContact: query({feature: 'core'}),
    isForum: query({feature: 'core'}),
    isMegagroup: query({feature: 'core'}),
    isMonoforum: query({feature: 'core'}),
    isRegularUser: query({feature: 'core'}),
    isSavedDialog: query({feature: 'core'}),
    noForwards: query({feature: 'core'}),
    peek: peek({feature: 'core'}),
    peekAll: peek({feature: 'core'}),
    peekPeer: peek({feature: 'core'}),
    resolveOutputPeer: query({feature: 'core'}),
    resolvePeerRef: query({feature: 'core'}),
    subscribe: subscribe({feature: 'core'})
  }
});
