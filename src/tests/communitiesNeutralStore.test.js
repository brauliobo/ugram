import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {createApp, h, nextTick} from 'vue';
import {describe, expect, it, vi} from 'vitest';
import '@helpers/peerIdPolyfill';
import {createCommunitiesStore} from '@stores/communities';
import {createCommunitiesAdapter} from '@/vue/adapters/communities';
import useCommunities from '@/vue/composables/useCommunities';

function community(id, title = 'Community') {
  return {_: 'community', id, title, pFlags: {}};
}

function full(id, about, linkedPeerIds = []) {
  return {
    _: 'communityFull',
    id,
    about,
    linked_peers: linkedPeerIds.map((peerId) => ({_: 'communityPeer', peer: {_: 'peerUser', user_id: peerId}}))
  };
}

function createStore() {
  const peers = {};
  let joinedCommunityIds = null;
  const derivedListeners = new Set();
  const store = createCommunitiesStore({
    getPeers: () => peers,
    getJoinedCommunityIds: () => joinedCommunityIds,
    subscribeDerived: [(listener) => {
      derivedListeners.add(listener);
      return () => derivedListeners.delete(listener);
    }]
  });
  return {
    peers,
    store,
    setJoined(ids) {
      joinedCommunityIds = ids;
      derivedListeners.forEach((listener) => listener());
    },
    emitPeerUpdate(peerId) {
      derivedListeners.forEach((listener) => listener(peerId));
    }
  };
}

describe('framework-neutral communities store', () => {
  it('preserves keyed identity, replaces reordered array items, and dedupes mirrors', () => {
    const {store} = createStore();
    const listener = vi.fn();
    store.subscribe(listener);
    store.reconcileCommunityFull(10, full(10, 'First', [1, 2]));
    const first = store.useCommunityFull(10)();
    const firstLinkedPeer = first.linked_peers[0];

    store.reconcileCommunityFull(10, full(10, 'First', [1, 2]));
    expect(listener).toHaveBeenCalledOnce();
    store.reconcileCommunityFull(10, full(10, 'Updated', [2, 1]));

    expect(store.useCommunityFull(10)()).toBe(first);
    expect(first.about).toBe('Updated');
    expect(first.linked_peers[0]).not.toBe(firstLinkedPeer);
    expect(first.linked_peers.map((item) => item.peer.user_id)).toEqual([2, 1]);
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('publishes manager mirrors in order and derives joined cache updates without requests', () => {
    const {peers, setJoined, store} = createStore();
    const listener = vi.fn();
    store.subscribe(listener);
    peers[10..toPeerId(true)] = community(10, 'First');
    setJoined([10]);
    expect(store.useJoinedCommunities()()).toEqual([peers[10..toPeerId(true)]]);

    store.reconcileCommunityPeerLinkRequestsState(10, {loaded: true, total: 2, items: []});
    store.reconcileCommunityPeerLinkRequestsState(10, {loaded: true, total: 1, items: []});
    const requestsSnapshot = store.useCommunityPeerLinkRequests(10)();
    store.reconcileCommunityFull(20, full(20, 'Unrelated'));
    expect(store.useCommunityPeerLinkRequests(10)()).toBe(requestsSnapshot);
    expect(store.useCommunityPendingRequestsCount(10)()).toBe(1);
    expect(listener).toHaveBeenCalledTimes(4);
  });

  it('ignores unrelated peer_cache_update events and preserves joinedCommunities array identity when unchanged', () => {
    const {emitPeerUpdate, peers, setJoined, store} = createStore();
    peers[10..toPeerId(true)] = community(10, 'First');
    peers[42] = {_: 'user', id: 42, first_name: 'Alice'};
    setJoined([10]);

    const joinedAccessor = store.useJoinedCommunities();
    const initialJoined = joinedAccessor();
    const storeListener = vi.fn();
    const joinedListener = vi.fn();
    store.subscribe(storeListener);
    joinedAccessor.subscribe(joinedListener);

    emitPeerUpdate(42);
    expect(storeListener).not.toHaveBeenCalled();
    expect(joinedListener).not.toHaveBeenCalled();

    store.reconcileCommunityFull(10, full(10, 'Updated'));
    expect(storeListener).toHaveBeenCalledTimes(1);
    expect(joinedAccessor()).toBe(initialJoined);
    expect(joinedListener).not.toHaveBeenCalled();

    emitPeerUpdate(10..toPeerId(true));
    expect(storeListener).toHaveBeenCalledTimes(2);
    expect(joinedListener).toHaveBeenCalledTimes(1);
  });

  it('owns Vue subscriptions for exactly the component lifetime', async() => {
    const {store} = createStore();
    const adapter = createCommunitiesAdapter(store);
    const unsubscribe = vi.fn();
    const subscribe = store.subscribe;
    store.subscribe = (listener) => {
      const stop = subscribe(listener);
      return () => {
        unsubscribe();
        stop();
      };
    };
    const target = document.createElement('div');
    const app = createApp({
      setup() {
        const {full: value} = useCommunities({adapter, communityId: 10});
        return () => h('span', value.value?.about || 'empty');
      }
    });

    app.mount(target);
    store.reconcileCommunityFull(10, full(10, 'Updated'));
    await nextTick();
    expect(target.textContent).toBe('Updated');
    app.unmount();
    expect(unsubscribe).toHaveBeenCalledOnce();
  });

  it('keeps the neutral and Vue boundaries free of Solid and blocking manager calls', () => {
    const files = [
      'src/stores/communities.js',
      'src/vue/adapters/communities.js',
      'src/vue/composables/useCommunities.js'
    ];
    const source = files.map((file) => readFileSync(resolve(file), 'utf8')).join('\n');
    expect(source).not.toMatch(/solid-js|\bcreateSignal|\bcreateMemo|\bcreateRoot|\bcreateStore\s*\(/);
    expect(source).not.toMatch(/rootScope\.managers|props\.managers|apiManager\.invoke/);

    for(const file of [
      'src/components/vueTabs/AddGroupToCommunityTab.vue',
      'src/components/vueTabs/EditCommunityTab.vue',
      'src/components/vueTabs/CommunityPendingRequestsTab.vue'
    ]) {
      expect(readFileSync(resolve(file), 'utf8'), file).toMatch(/useCommunities/);
    }
  });
});
