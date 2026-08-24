import {appStateSource} from '@stores/appStateSource';

export function createAppStateAdapter(source = appStateSource) {
  const createSnapshot = () => ({...source.getSnapshot()});

  return {
    getSnapshot: createSnapshot,
    set: source.set,
    subscribe(listener, lifecycle) {
      if(lifecycle?.disposed) {
        return () => {};
      }

      const unsubscribeSource = source.subscribe((_snapshot, change) => listener(createSnapshot(), change));
      let subscribed = true;
      const unregisterLifecycle = lifecycle?.onDispose(() => unsubscribe());
      function unsubscribe() {
        if(!subscribed) {
          return;
        }
        subscribed = false;
        unsubscribeSource();
        unregisterLifecycle?.();
      }
      return unsubscribe;
    }
  };
}
