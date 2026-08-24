import I18n from '@lib/langPack';
const defaultI18nSource = I18n;
export function createI18nAdapter(source = defaultI18nSource) {
    return {
        t(key, args) {
            return source.format(key, true, args);
        },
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
