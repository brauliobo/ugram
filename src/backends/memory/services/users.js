import {BACKEND_EVENTS} from '@backend/contract/events';
import {makeMemoryUser} from '../entities';
import {buildService} from './helpers';

export function createMemoryUsersService(store, events, context) {
  return buildService('users', context, {
    setOnline: (offline) => {
      const user = makeMemoryUser({...store.users.get(store.myId), status: offline ? 'offline' : 'online'});
      store.putUser(user);
      events.dispatch(BACKEND_EVENTS.USER_UPDATE, user.id);
    },
    getSelf: () => store.users.get(store.myId)
  });
}
