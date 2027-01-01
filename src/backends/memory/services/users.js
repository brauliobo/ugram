import {buildService} from './helpers';

export function createMemoryUsersService(store, _events, context) {
  return buildService('users', context, {
    getSelf: () => store.users.get(store.myId)
  });
}
