import {defineDomainContract, command, query} from './declare';

export const usersContract = defineDomainContract({
  domain: 'users',
  methods: {
    fetchUsers: query({feature: 'core'}),
    getBlocked: query({feature: 'users.block'}),
    getSelf: query({feature: 'core'}),
    getStarsAmount: query({feature: 'payments.stars'}),
    indexMyself: query({feature: 'core'}),
    resolveUserRef: query({feature: 'core'}),
    setBlocked: command({feature: 'users.block'}),
    toggleNoPaidMessagesException: command({feature: 'payments.stars'}),
    updateCachedUserFullStarsAmount: command({feature: 'core'}),
    updateEmojiStatus: command({feature: 'users.emojiStatus'}),
    setOnline: command({feature: 'users.presence'})
  }
});
