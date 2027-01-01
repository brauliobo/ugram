import {defineDomainContract, command, peek, query} from './declare';

export const usersContract = defineDomainContract({
  domain: 'users',
  methods: {
    canEdit: query({feature: 'core'}),
    checkUsername: query({feature: 'users.usernames'}),
    deleteContacts: command({feature: 'contacts'}),
    fetchUsers: query({feature: 'core'}),
    getBlocked: query({feature: 'users.block'}),
    getContacts: query({feature: 'contacts'}),
    getContactsPeerIds: query({feature: 'contacts'}),
    getSelf: query({feature: 'core'}),
    getStarsAmount: query({feature: 'payments.stars'}),
    getUser: query({feature: 'core'}),
    getUserStatus: query({feature: 'core'}),
    getUserStatusForSort: query({feature: 'core'}),
    hasUser: query({feature: 'core'}),
    indexMyself: query({feature: 'core'}),
    isBot: query({feature: 'core'}),
    isBotforum: query({feature: 'core'}),
    isContact: query({feature: 'core'}),
    isNonContactUser: query({feature: 'core'}),
    isRegularUser: query({feature: 'core'}),
    isUserOnlineVisible: query({feature: 'core'}),
    peekUser: peek({feature: 'core'}),
    resolveUserByUsername: query({feature: 'users.usernames'}),
    resolveUsername: query({feature: 'users.usernames'}),
    resolveUserRef: query({feature: 'core'}),
    testSelfSearch: query({feature: 'core'}),
    setBlocked: command({feature: 'users.block'}),
    toggleNoPaidMessagesException: command({feature: 'payments.stars'}),
    updateCachedUserFullStarsAmount: command({feature: 'core'}),
    updateEmojiStatus: command({feature: 'users.emojiStatus'}),
    setOnline: command({feature: 'users.presence'}),
    updateUsername: command({feature: 'users.usernames'})
  }
});
