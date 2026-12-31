import backend from '@backend';

export default function subscribeToRootScopeEvent(name, listener, lifecycle, source = backend.events) {
  if(lifecycle?.disposed) {
    return () => {};
  }

  const release = source.on(name, listener);
  let subscribed = true;
  let unregisterLifecycle = () => {};
  const unsubscribe = () => {
    if(!subscribed) {
      return;
    }

    subscribed = false;
    release();
    unregisterLifecycle();
  };

  if(lifecycle?.onDispose) {
    unregisterLifecycle = lifecycle.onDispose(unsubscribe);
  }
  return unsubscribe;
}
