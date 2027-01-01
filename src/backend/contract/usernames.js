import {defineDomainContract, command, query} from './declare';

export const usernamesContract = defineDomainContract({
  domain: 'usernames',
  methods: {
    getCollectibleInfo: query({feature: 'users.usernames'}),
    reorder: command({feature: 'users.usernames'}),
    toggle: command({feature: 'users.usernames'})
  }
});
