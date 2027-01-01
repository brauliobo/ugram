import {defineDomainContract, command, query} from './declare';

export const usersContract = defineDomainContract({
  domain: 'users',
  methods: {
    getBlocked: query({
      feature: 'users.block',
      params: ['{cursor?, limit, stories?}'],
      returns: '{items: PeerId[], total, nextCursor?, isEnd}'
    }),
    replaceBlocked: command({feature: 'users.block', params: ['{peerIds, previous, stories}']}),
    getSelf: query({feature: 'core'}),
    setBlocked: command({feature: 'users.block'}),
    setOnline: command({feature: 'users.presence', params: ['online: boolean']})
  }
});
