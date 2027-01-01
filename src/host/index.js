import {hostOperations} from '@/host/runtime';
import caches from '@/host/caches';
import {events} from '@/host/events';
import history from '@/host/history';
import objectUrls from '@/host/objectUrls';
import push from '@/host/push';
import security from '@/host/security';
import state from '@/host/state';
import tabs from '@/host/tabs';
import workers from '@/host/workers';

export {HOST_EVENT_NAMES, HOST_EVENTS} from '@/host/eventNames';

export const host = Object.freeze({
  get botStorage() {
    return hostOperations.botStorage;
  },
  caches,
  get downloads() {
    return hostOperations.downloads;
  },
  events,
  history,
  objectUrls,
  push,
  security,
  state,
  tabs,
  workers
});

export default host;
