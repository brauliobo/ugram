import {defineDomainContract, command, query} from './declare';

export const passportContract = defineDomainContract({
  domain: 'passport',
  methods: {
    getRequest: query({feature: 'passport'}),
    unlock: command({feature: 'passport'}),
    getLanguages: query({feature: 'passport'}),
    getValue: query({feature: 'passport'}),
    getScan: query({feature: 'passport'}),
    save: command({feature: 'passport'}),
    remove: command({feature: 'passport'}),
    authorize: command({feature: 'passport'})
  }
});
