import {buildService} from './helpers';

export function createMemoryAccountService(store) {
  return buildService({
    isPeerMuted: ({peerId}) => store.isPeerMuted(peerId)
  });
}
