import {describe, expect, it, vi} from 'vitest';
import {createObservableSnapshot} from '@helpers/observableSnapshot';
import {createAdapterLifecycle} from '@/vue/adapters/lifecycle';
import {createPeersAdapter} from '@/vue/adapters/peers';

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
});
