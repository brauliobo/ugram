import {hostEvents} from '@/host/events';

export {HOST_EVENT_NAMES, HOST_EVENTS} from '@/host/eventNames';
export {hostEvents};

export const host = Object.freeze({
  events: hostEvents
});

export default host;
