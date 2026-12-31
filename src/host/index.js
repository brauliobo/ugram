import hostEvents, {createHostEventsBus, HOST_EVENT_NAMES, HOST_EVENTS} from './events';

export const host = Object.freeze({
  events: hostEvents
});

export {
  createHostEventsBus,
  HOST_EVENT_NAMES,
  HOST_EVENTS,
  hostEvents
};

export default host;
