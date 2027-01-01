import {defineDomainContract, command, query} from './declare';

export const draftsContract = defineDomainContract({
  domain: 'drafts',
  methods: {
    clearAll: command({feature: 'messages.drafts'}),
    get: query({feature: 'messages.drafts'})
  }
});
