import {createApp, h, nextTick} from 'vue';
import {describe, expect, it, vi} from 'vitest';
import {createObservableSnapshot} from '@helpers/observableSnapshot';
import {createAdapterLifecycle} from '@/vue/adapters/lifecycle';
import {createPeersAdapter} from '@/vue/adapters/peers';
import usePeers from '@/vue/composables/usePeers';

function source() {
  const observable = createObservableSnapshot({change: undefined, revision: 0, value: {}});
  return {
    source: observable,
    getPeer: (peerId) => observable.getSnapshot().value[peerId]
  };
}

describe('peers Vue adapter', () => {
  it('reads neutral peer snapshots and releases lifecycle subscriptions', () => {
    const peers = source();
    const lifecycle = createAdapterLifecycle();
    const listener = vi.fn();
    const adapter = createPeersAdapter(peers);
    adapter.subscribe(listener, lifecycle);

    peers.source.setSnapshot({
      change: {peerId: -7},
      revision: 1,
      value: {'-7': {_: 'channel', id: 7, title: 'Community'}}
    });

    expect(adapter.getPeer(-7)?.title).toBe('Community');
    expect(listener).toHaveBeenCalledTimes(1);
    lifecycle.dispose();
    peers.source.setSnapshot({change: undefined, revision: 2, value: {}});
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('filters usePeers updates to only tracked peer ids', async() => {
    const peers = source();
    const adapter = createPeersAdapter(peers);
    const renders = vi.fn();
    const target = document.createElement('div');
    const app = createApp({
      setup() {
        const {peer} = usePeers({adapter});
        const tracked = peer(-7);
        return () => {
          renders();
          return h('span', tracked.value?.title || 'empty');
        };
      }
    });

    app.mount(target);
    expect(renders).toHaveBeenCalledTimes(1);

    peers.source.setSnapshot({
      change: {peerId: 99},
      revision: 1,
      value: {'99': {_: 'user', id: 99, first_name: 'Other'}}
    });
    await nextTick();
    expect(renders).toHaveBeenCalledTimes(1);

    peers.source.setSnapshot({
      change: {peerId: -7},
      revision: 2,
      value: {'-7': {_: 'channel', id: 7, title: 'Tracked'}}
    });
    await nextTick();
    expect(renders).toHaveBeenCalledTimes(2);
    expect(target.textContent).toBe('Tracked');
    app.unmount();
  });
});
