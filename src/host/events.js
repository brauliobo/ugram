import {hostOperations} from '@/host/runtime';
import {HOST_EVENT_NAMES} from '@/host/eventNames';

const HOST_EVENT_SET = new Set(HOST_EVENT_NAMES);

function assertHostEvent(name) {
  if(!HOST_EVENT_SET.has(name)) {
    throw new Error(`Unknown host event "${name}"`);
  }
}

/**
 * App-wide events. `emit` reaches this tab, the other tabs and the tabs of other accounts
 * (through the shared worker); `emitLocal` stays in this tab.
 */
export const events = Object.freeze({
  on(name, listener) {
    assertHostEvent(name);
    return hostOperations.events.on(name, listener);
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
