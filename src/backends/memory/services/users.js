import {buildService} from './helpers';
import {makeMemoryPeerRef} from '../entities';

export function createMemoryUsersService(store, _events, context) {
  const getUser = (userId) => store.users.get(Number(userId));

  return buildService('users', context, {
    getSelf: () => store.users.get(store.myId),
    fetchUsers: (ids = []) => ids.map((id) => getUser(id)).filter(Boolean),
    resolveUserRef: (userId) => makeMemoryPeerRef(Number(userId))
  });
}
