import '@helpers/peerIdPolyfill';
import {describe, expect, it, vi} from 'vitest';
import {createBlockedUsersController, type BlockedUsersListAdapter} from '@components/sidebarLeft/tabs/blockedUsersController';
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
  const list: BlockedUsersListAdapter = {
    count: () => peerIds.length,
    has: (peerId) => peerIds.includes(peerId),
    add: vi.fn((peerId) => {
      if(!peerIds.includes(peerId)) peerIds.push(peerId);
    }),
    remove: vi.fn((peerId) => {
      const index = peerIds.indexOf(peerId);
      if(index !== -1) peerIds.splice(index, 1);
    })
  };

  return {list, peerIds};
}

describe('blocked users controller', () => {
  it('loads the initial page, appends more users, and stops at the server count', async() => {
    const {list, peerIds} = createList();
    const getBlocked = vi.fn()
    .mockResolvedValueOnce({count: 3, peerIds: [3 as PeerId, 4 as PeerId]})
    .mockResolvedValueOnce({count: 3, peerIds: []});
    const controller = createBlockedUsersController({
      peerIds: [1 as PeerId],
      getBlocked,
      toggleBlock: vi.fn(async() => {}),
      list,
      loadCount: 2
    });

    controller.start();
    await controller.loadMore();
    expect(peerIds).toEqual([1 as PeerId, 3 as PeerId, 4 as PeerId]);
    await controller.loadMore();
    expect(getBlocked).toHaveBeenCalledTimes(1);
  });

  it('reflects block events, forwards actions, and cleans up listeners', async() => {
    const events = createEventSource();
    const {list, peerIds} = createList();
    const toggleBlock = vi.fn(async() => {});
    const controller = createBlockedUsersController({
      peerIds: [],
      getBlocked: vi.fn(async() => ({count: 0, peerIds: []})),
      toggleBlock,
      list,
      eventSource: events.source
    });

    controller.block(7 as PeerId);
    controller.unblock(7 as PeerId);
    expect(toggleBlock).toHaveBeenNthCalledWith(1, 7 as PeerId, true);
    expect(toggleBlock).toHaveBeenNthCalledWith(2, 7 as PeerId, false);

    events.dispatch('peer_block', {peerId: 7 as PeerId, blocked: true});
    expect(peerIds).toEqual([7 as PeerId]);
    events.dispatch('peer_block', {peerId: 7 as PeerId, blocked: false});
    expect(peerIds).toEqual([]);

    controller.dispose();
    events.dispatch('peer_block', {peerId: 8 as PeerId, blocked: true});
    expect(peerIds).toEqual([]);
  });
});
