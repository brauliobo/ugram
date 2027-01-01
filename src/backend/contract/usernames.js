import {defineDomainContract, command, query} from './declare';

export const usernamesContract = defineDomainContract({
  domain: 'usernames',
  methods: {
    check: query({feature: 'users.usernames'}),
    getCollectibleInfo: query({feature: 'users.usernames', returns: 'CollectibleInfo'}),
    reorder: command({feature: 'users.usernames'}),
    resolve: query({feature: 'users.usernames'}),
    toggle: command({feature: 'users.usernames'}),
    update: command({feature: 'users.usernames'})
  }
});
