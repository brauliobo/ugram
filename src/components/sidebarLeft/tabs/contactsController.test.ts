import '@helpers/peerIdPolyfill';
import {describe, expect, it, vi} from 'vitest';
import {createContactsController, type ContactsListAdapter} from '@components/sidebarLeft/tabs/contactsController';
import type {RootScopeEventSource} from '@/vue/adapters';

function createEventSource() {
  const listeners = new Map<string, Set<(value: any) => void>>();
  const source: RootScopeEventSource = {
    addEventListener(name, listener) {
      let set = listeners.get(name as string);
      if(!set) listeners.set(name as string, set = new Set());
      set.add(listener as (value: any) => void);
    },
    removeEventListener(name, listener) {
      listeners.get(name as string)?.delete(listener as (value: any) => void);
    }
  } as RootScopeEventSource;

  return {
    source,
    dispatch(name: string, value: any) {
      listeners.get(name)?.forEach((listener) => listener(value));
    }
  };
}

function createList() {
  const peerIds: PeerId[] = [];
  const list: ContactsListAdapter = {
    clear: vi.fn(() => peerIds.splice(0)),
    create: vi.fn(),
    add: vi.fn((peerId) => {
      if(!peerIds.includes(peerId)) peerIds.push(peerId);
    }),
    delete: vi.fn((peerId) => {
      const index = peerIds.indexOf(peerId);
      if(index !== -1) peerIds.splice(index, 1);
    })
  };

  return {list, peerIds};
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((resolvePromise) => resolve = resolvePromise);
  return {promise, resolve};
}

describe('contacts controller', () => {
  it('ignores an obsolete contacts response and paginates the current query', async() => {
    const first = deferred<PeerId[]>();
    const second = deferred<PeerId[]>();
    const requests = [first.promise, second.promise];
    const {list, peerIds} = createList();
    const controller = createContactsController({
      getContactsPeerIds: vi.fn(() => requests.shift()!),
      isContact: vi.fn(async() => true),
      list,
      getPageSize: () => 1
    });

    const firstOpen = controller.open('old');
    const secondOpen = controller.open('new');
    first.resolve([1 as PeerId]);
    await firstOpen;
    expect(list.create).not.toHaveBeenCalled();

    second.resolve([2 as PeerId, 3 as PeerId]);
    await secondOpen;
    expect(peerIds).toEqual([2 as PeerId]);
    controller.loadMore();
    expect(peerIds).toEqual([2 as PeerId, 3 as PeerId]);
  });

  it('updates the visible list from contacts events and unregisters on dispose', async() => {
    const events = createEventSource();
    const {list, peerIds} = createList();
    const controller = createContactsController({
      getContactsPeerIds: vi.fn(async() => [1 as PeerId]),
      isContact: vi.fn(async(userId) => userId === 2),
      list,
      getPageSize: () => 10,
      eventSource: events.source
    });

    await controller.open();
    events.dispatch('contacts_update', 2 as UserId);
    await Promise.resolve();
    expect(peerIds).toEqual([1 as PeerId, (2 as UserId).toPeerId()]);

    controller.dispose();
    events.dispatch('contacts_update', 1 as UserId);
    await Promise.resolve();
    expect(peerIds).toEqual([1 as PeerId, (2 as UserId).toPeerId()]);
  });
});
