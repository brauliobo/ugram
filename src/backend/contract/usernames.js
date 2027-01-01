import {defineDomainContract, command, query} from './declare';

export const usernamesContract = defineDomainContract({
  domain: 'usernames',
  methods: {
    getCollectibleInfo: query({feature: 'users.usernames', returns: 'CollectibleInfo'}),
    check: query({feature: 'users.usernames', params: ['{username, peerId?}'], returns: 'boolean'}),
    reorder: command({feature: 'users.usernames'}),
    resolve: query({feature: 'users.usernames'}),
    toggle: command({feature: 'users.usernames'}),
    update: command({feature: 'users.usernames', params: ['{username, peerId?}'], returns: 'void'})
  }
});
