import {defineDomainContract, command, query} from './declare';

export const usersContract = defineDomainContract({
  domain: 'users',
  methods: {
    checkUsername: query({feature: 'users.usernames'}),
    fetchUsers: query({feature: 'core'}),
    getBlocked: query({feature: 'users.block'}),
    getSelf: query({feature: 'core'}),
    getStarsAmount: query({feature: 'payments.stars'}),
    indexMyself: query({feature: 'core'}),
    resolveUserByUsername: query({feature: 'users.usernames'}),
    resolveUsername: query({feature: 'users.usernames'}),
    resolveUserRef: query({feature: 'core'}),
    setBlocked: command({feature: 'users.block'}),
    toggleNoPaidMessagesException: command({feature: 'payments.stars'}),
    updateCachedUserFullStarsAmount: command({feature: 'core'}),
    updateEmojiStatus: command({feature: 'users.emojiStatus'}),
    setOnline: command({feature: 'users.presence'}),
    updateUsername: command({feature: 'users.usernames'})
  }
});
