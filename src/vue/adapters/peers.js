import {peersStore} from '@stores/peers';

export function createPeersAdapter(source = peersStore) {
  return {
    getPeer: source.getPeer,
    subscribe(listener, lifecycle) {
      if(lifecycle.disposed) return () => {};
      const unsubscribeSource = source.source.subscribe(listener);
      let subscribed = true;
      const unregisterLifecycle = lifecycle.onDispose(() => unsubscribe());
      function unsubscribe() {
        if(!subscribed) return;
        subscribed = false;
        unsubscribeSource();
        unregisterLifecycle();
      }
      return unsubscribe;
    }
  };
}
