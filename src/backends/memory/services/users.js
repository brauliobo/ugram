import {buildService} from './helpers';
import {makeMemoryPeerRef} from '../entities';

export function createMemoryUsersService(store, _events, context) {
  const getUser = (userId) => store.users.get(Number(userId));

  return buildService('users', context, {
    getSelf: () => store.users.get(store.myId),
    fetchUsers: (ids = []) => ids.map((id) => getUser(id)).filter(Boolean),
    resolveUserByUsername: (handle) => {
      const normalized = String(handle || '').replace(/^@/, '').toLowerCase();
      return [...store.users.values()].find((u) => u.handle.toLowerCase() === normalized);
    },
    resolveUsername: (handle) => {
      const normalized = String(handle || '').replace(/^@/, '').toLowerCase();
      return [...store.users.values()].find((u) => u.handle.toLowerCase() === normalized) ||
        [...store.chats.values()].find((c) => c.handle.toLowerCase() === normalized);
    },
    resolveUserRef: (userId) => makeMemoryPeerRef(Number(userId))
  });
}
