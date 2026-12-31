import {buildService} from './helpers';
import {makeMemoryPeerRef} from '../entities';

export function createMemoryUsersService(store, _events, context) {
  const getUser = (userId) => store.users.get(Number(userId));

  return buildService('users', context, {
    getSelf: () => store.users.get(store.myId),
    getUser,
    hasUser: (userId) => store.users.has(Number(userId)),
    fetchUsers: (ids = []) => ids.map((id) => getUser(id)).filter(Boolean),
    getContacts: () => [...store.users.values()].filter((u) => u.flags.contact),
    getContactsPeerIds: () => [...store.users.values()].filter((u) => u.flags.contact).map((u) => u.id),
    isBot: (userId) => Boolean(getUser(userId)?.flags?.bot),
    isBotforum: () => false,
    isContact: (userId) => Boolean(getUser(userId)?.flags?.contact),
    isNonContactUser: (userId) => {
      const u = getUser(userId);
      return Boolean(u && !u.flags.contact && !u.flags.self);
    },
    isRegularUser: (userId) => {
      const u = getUser(userId);
      return Boolean(u && !u.flags.bot && !u.flags.deleted);
    },
    getUserStatus: (userId) => getUser(userId)?.status ?? 'offline',
    resolveUserByUsername: (handle) => {
      const normalized = String(handle || '').replace(/^@/, '').toLowerCase();
      return [...store.users.values()].find((u) => u.handle.toLowerCase() === normalized);
    },
    resolveUsername: (handle) => {
      const normalized = String(handle || '').replace(/^@/, '').toLowerCase();
      return [...store.users.values()].find((u) => u.handle.toLowerCase() === normalized) ||
        [...store.chats.values()].find((c) => c.handle.toLowerCase() === normalized);
    },
    resolveUserRef: (userId) => makeMemoryPeerRef(Number(userId)),
    searchContacts: (query = '') => {
      const q = String(query).toLowerCase();
      return [...store.users.values()]
        .filter((u) => `${u.firstName} ${u.lastName} ${u.handle}`.toLowerCase().includes(q))
        .map((u) => u.id);
    }
  }, {
    peekUser: (userId) => getUser(userId)
  });
}
