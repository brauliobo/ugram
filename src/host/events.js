import EventListenerBase from '@helpers/eventListenerBase';
import {hostOperations, subscribeTargetEvent} from '@/host/runtime';
import {HOST_EVENT_NAMES} from '@/host/eventNames';

const localEvents = new EventListenerBase();
const HOST_EVENT_SET = new Set(HOST_EVENT_NAMES);

function assertHostEvent(name) {
  if(!HOST_EVENT_SET.has(name)) {
    throw new Error(`Unknown host event "${name}"`);
  }
}

const dispatch = (name, ...args) => localEvents.dispatchEvent(name, ...args);
export const localEventOperations = Object.freeze({emit: dispatch, emitLocal: dispatch});

export function connectHostEvents(source) {
  for(const name of HOST_EVENT_NAMES) {
    source.addEventListener(name, (...args) => localEvents.dispatchEvent(name, ...args));
  }
}

/**
 * App-wide events. `emit` reaches this tab, the other tabs and the tabs of other accounts
 * (through the shared worker); `emitLocal` stays in this tab.
 */
export const events = Object.freeze({
  on(name, listener) {
    assertHostEvent(name);
    return subscribeTargetEvent(localEvents, name, listener);
  },
  emit(name, ...args) {
    assertHostEvent(name);
    hostOperations.events.emit(name, ...args);
  },
  emitLocal(name, ...args) {
    assertHostEvent(name);
    hostOperations.events.emitLocal(name, ...args);
  }
});
