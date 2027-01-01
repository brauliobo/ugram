import {buildService} from './helpers';

export function createMemoryAccountService(store, _events, context) {
  return buildService('account', context, {
    isPeerMuted: ({peerId}) => store.isPeerMuted(peerId)
  });
}
