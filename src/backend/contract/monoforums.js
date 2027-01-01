import {defineDomainContract, query} from './declare';

export const monoforumsContract = defineDomainContract({
  domain: 'monoforums',
  methods: {
    getDialogByParent: query({feature: 'monoforums'}),
    getDialogs: query({feature: 'monoforums'})
  }
});
