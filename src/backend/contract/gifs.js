import {defineDomainContract, command, query} from './declare';

export const gifsContract = defineDomainContract({
  domain: 'gifs',
  methods: {
    addRecent: command({feature: 'gifs'}),
    getSaved: query({feature: 'gifs'}),
    save: command({feature: 'gifs'}),
    search: query({feature: 'gifs', params: ['query', 'cursor?'], returns: 'GifsPage'})
  }
});
