import {hostOperations} from '@/host/runtime';
import caches from '@/host/caches';
import {events} from '@/host/events';
import history from '@/host/history';
import push from '@/host/push';
import security from '@/host/security';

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
  get objectUrls() {
    return hostOperations.objectUrls;
  },
  push,
  security,
  get state() {
    return hostOperations.state;
  },
  get tabs() {
    return hostOperations.tabs;
  },
  get workers() {
    return hostOperations.workers;
  }
});

export default host;
