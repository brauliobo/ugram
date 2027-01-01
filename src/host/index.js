import botStorage from '@/host/botStorage';
import downloads from '@/host/downloads';
import {events} from '@/host/events';
import objectUrls from '@/host/objectUrls';
import tabs from '@/host/tabs';
import workers from '@/host/workers';

export {HOST_EVENT_NAMES, HOST_EVENTS} from '@/host/eventNames';

export const host = Object.freeze({
  botStorage,
  downloads,
  events,
  objectUrls,
  tabs,
  workers
});

export default host;
