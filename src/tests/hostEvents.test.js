import {describe, expect, it} from 'vitest';
import {createHostEventsBus, HOST_EVENTS} from '@/host';
import {createUiEventsBus, UI_EVENTS} from '@/ui/uiEvents';

function createInMemoryBroadcastHub() {
  const peers = new Set();
  return function createChannel() {
    const listeners = new Set();
    const port = {
      addEventListener(type, fn) {
        if(type === 'message') listeners.add(fn);
      },
      removeEventListener(type, fn) {
        if(type === 'message') listeners.delete(fn);
      },
      postMessage(data) {
        for(const other of peers) {
          if(other === port) continue;
          other.deliver({data});
        }
      },
      deliver(event) {
        for(const fn of listeners) fn(event);
      },
      close() {
        peers.delete(port);
        listeners.clear();
      }
    };
    peers.add(port);
    return port;
  };
}

describe('host.events cross-tab app-wide event bus', () => {
  it('delivers host events synchronously locally and across tabs, and supports unsubscribe', () => {
    const createChannel = createInMemoryBroadcastHub();
    const tab1 = createHostEventsBus({createChannel});
    const tab2 = createHostEventsBus({createChannel});

    const seen1 = [];
    const seen2 = [];
    const off1 = tab1.on(HOST_EVENTS.THEME_CHANGED, (payload) => seen1.push(payload));
    const off2 = tab2.on(HOST_EVENTS.THEME_CHANGED, (payload) => seen2.push(payload));

    tab1.emit(HOST_EVENTS.THEME_CHANGED, {theme: 'night'});
    expect(seen1).toEqual([{theme: 'night'}]);
    expect(seen2).toEqual([{theme: 'night'}]);

    off2();
    tab1.emit(HOST_EVENTS.THEME_CHANGED, {theme: 'day'});
    expect(seen1).toEqual([{theme: 'night'}, {theme: 'day'}]);
    expect(seen2).toEqual([{theme: 'night'}]);

    off1();
    tab1.destroy();
    tab2.destroy();
  });

  it('rejects unknown host event names and stays separate from single-tab uiEvents', () => {
    const tab = createHostEventsBus({createChannel: createInMemoryBroadcastHub()});
    expect(() => tab.on('host:not_a_real_event', () => {})).toThrow(/Unknown host event/i);
    expect(() => tab.emit('host:not_a_real_event')).toThrow(/Unknown host event/i);

    const ui1 = createUiEventsBus();
    const ui2 = createUiEventsBus();
    const ui2Seen = [];
    ui2.on(UI_EVENTS.RIGHT_SIDEBAR_TOGGLE, (v) => ui2Seen.push(v));
    ui1.emit(UI_EVENTS.RIGHT_SIDEBAR_TOGGLE, true);
    expect(ui2Seen).toEqual([]);
    tab.destroy();
  });
});
