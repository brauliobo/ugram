import {describe, expect, it, vi} from 'vitest';
import {createAppStateSource} from '@stores/appStateSource';
import {createAppStateAdapter} from '@/vue/adapters/appState';
import {createAdapterLifecycle} from '@/vue/adapters/lifecycle';

describe('Vue app state adapter', () => {
  it('provides new renderer snapshots and releases subscriptions with the lifecycle', () => {
    const source = createAppStateSource({persist: vi.fn()});
    const adapter = createAppStateAdapter(source);
    const lifecycle = createAdapterLifecycle();
    const listener = vi.fn();
    const first = adapter.getSnapshot();
    adapter.subscribe(listener, lifecycle);

    source.setSilent('authState', {_: 'authStateSignedOut'});
    const emitted = listener.mock.calls[0][0];
    expect(emitted).not.toBe(first);
    expect(emitted.authState._).toBe('authStateSignedOut');

    lifecycle.dispose();
    source.setSilent('authState', {_: 'authStateSignedIn'});
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
