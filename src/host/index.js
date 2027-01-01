import {events} from '@/host/events';
import tabs from '@/host/tabs';

export {HOST_EVENT_NAMES, HOST_EVENTS} from '@/host/eventNames';

export const host = Object.freeze({
  events,
  tabs
});

export default host;
