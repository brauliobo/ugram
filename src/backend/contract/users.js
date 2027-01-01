import {defineDomainContract, command, query} from './declare';

export const usersContract = defineDomainContract({
  domain: 'users',
  methods: {
    fetchUsers: query({feature: 'core'}),
    getBlocked: query({feature: 'users.block'}),
    getSelf: query({feature: 'core'}),
    indexMyself: query({feature: 'core'}),
    resolveUserRef: query({feature: 'core'}),
    setBlocked: command({feature: 'users.block'}),
    updateCachedUserFullStarsAmount: command({feature: 'core'}),
    setOnline: command({feature: 'users.presence'})
  }
});
