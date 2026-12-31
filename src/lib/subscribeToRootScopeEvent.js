import backend from '@backend';

export default function subscribeToRootScopeEvent(name, listener, lifecycle, source = backend.events) {
  if(lifecycle?.disposed) {
    return () => {};
  }

  let subscribed = true;
  let unregisterLifecycle = () => {};
  const unsubscribe = () => {
    if(!subscribed) {
      return;
    }

    subscribed = false;
    source.removeEventListener(name, listener);
    unregisterLifecycle();
  };

  source.addEventListener(name, listener);
  if(lifecycle?.onDispose) {
    unregisterLifecycle = lifecycle.onDispose(unsubscribe);
  }
  return unsubscribe;
}
