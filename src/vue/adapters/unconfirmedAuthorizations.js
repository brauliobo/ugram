import unconfirmedAuthorizations from '@stores/unconfirmedAuthorizations';

export function createUnconfirmedAuthorizationsAdapter(source = unconfirmedAuthorizations) {
  return {
    getSnapshot: source.getSnapshot,
    subscribe(listener, lifecycle) {
      if(lifecycle.disposed) {
        return () => {};
      }

      const unsubscribeSource = source.subscribe(listener);
      let subscribed = true;
      const unregisterLifecycle = lifecycle.onDispose(() => unsubscribe());
      function unsubscribe() {
        if(!subscribed) {
          return;
        }

        subscribed = false;
        unsubscribeSource();
        unregisterLifecycle();
      }

      return unsubscribe;
    }
  };
}
