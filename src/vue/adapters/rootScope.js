import rootScope from '@lib/rootScope';
export function subscribeToRootScopeEvent(name, listener, lifecycle, source = rootScope) {
    if (lifecycle.disposed) {
        return () => { };
    }
    let subscribed = true;
    let unregisterLifecycle = () => { };
    const unsubscribe = () => {
        if (!subscribed) {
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
