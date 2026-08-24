import type {RootScope, BroadcastEvents, BroadcastEventsListeners} from '@lib/rootScope';
import rootScope from '@lib/rootScope';
import type {AdapterCleanup, AdapterLifecycle} from '@/vue/adapters/lifecycle';

export type RootScopeEventName = keyof BroadcastEvents;
export type RootScopeEventSource = Pick<RootScope, 'addEventListener' | 'removeEventListener'>;

export function subscribeToRootScopeEvent<Name extends RootScopeEventName>(
  name: Name,
  listener: BroadcastEventsListeners[Name],
  lifecycle: AdapterLifecycle,
  source: RootScopeEventSource = rootScope
): AdapterCleanup {
  if(lifecycle.disposed) {
    return () => {};
  }

  let subscribed = true;
  let unregisterLifecycle: AdapterCleanup = () => {};

  const unsubscribe = () => {
    if(!subscribed) {
      return;
    }

    subscribed = false;
    source.removeEventListener(name, listener);
    unregisterLifecycle();
  };

  source.addEventListener(name, listener);
  unregisterLifecycle = lifecycle.onDispose(unsubscribe);

  return unsubscribe;
}
