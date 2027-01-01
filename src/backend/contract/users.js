import {defineDomainContract, command, query} from './declare';

export const usersContract = defineDomainContract({
  domain: 'users',
  methods: {
    getBlocked: query({
      feature: 'users.block',
      params: ['{cursor?, limit}'],
      returns: '{items: PeerId[], total, nextCursor?, isEnd}'
    }),
    getSelf: query({feature: 'core'}),
    setBlocked: command({feature: 'users.block'}),
    setOnline: command({feature: 'users.presence', params: ['online: boolean']})
  }
});
