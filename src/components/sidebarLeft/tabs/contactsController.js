import { createAdapterLifecycle } from '@/vue/adapters/lifecycle';
import { subscribeToRootScopeEvent } from '@/vue/adapters/rootScope';
import backend, {BACKEND_EVENTS} from '@backend';
export function createContactsController(options) {
    const lifecycle = createAdapterLifecycle();
    let generation = 0;
    let remaining = [];
    let listReady = false;
    let currentQuery;
    let isLoading = false;
    let hasLoaded = false;
    let isEmpty = false;
    let error;
    const listeners = new Set();
    const notify = () => {
        const snapshot = { isLoading, hasLoaded, isEmpty, error, query: currentQuery };
        listeners.forEach((listener) => listener(snapshot));
    };
    const renderPage = () => {
        if (!listReady)
            return;
        const pageSize = Math.max(1, options.getPageSize());
        const page = remaining.splice(0, pageSize);
        page.forEach((peerId) => options.list.add(peerId));
    };
    const onContactsUpdate = async(userId) => {
        if (currentQuery || !listReady) {
            await open(currentQuery);
            return;
        }
        const isContact = await options.isContact(userId);
        if (lifecycle.disposed || !listReady)
            return;
        const peerId = userId.toPeerId();
        if (isContact)
            options.list.add(peerId);
        else
            options.list.delete(peerId);
    };
    subscribeToRootScopeEvent(BACKEND_EVENTS.CONTACTS_UPDATE, onContactsUpdate, lifecycle, options.eventSource);
    const open = async(query) => {
        const currentGeneration = ++generation;
        currentQuery = query || undefined;
        isLoading = true;
        error = undefined;
        notify();
        try {
            const contacts = await options.getContactsPeerIds(currentQuery, undefined, 'online');
            if(lifecycle.disposed || currentGeneration !== generation)
                return;
            options.list.clear();
            options.list.create();
            listReady = true;
            remaining = contacts.slice();
            isEmpty = !contacts.length;
            hasLoaded = true;
            renderPage();
        }
        catch(loadError) {
            if(lifecycle.disposed || currentGeneration !== generation)
                return;
            error = loadError instanceof Error ? loadError : new Error('Could not load contacts');
            isEmpty = false;
        }
        finally {
            if(!lifecycle.disposed && currentGeneration === generation) {
                isLoading = false;
                notify();
            }
        }
    };
    return {
        open,
        loadMore: renderPage,
        subscribe(listener) {
            listeners.add(listener);
            listener({ isLoading, hasLoaded, isEmpty, error, query: currentQuery });
            return () => listeners.delete(listener);
        },
        dispose() {
            lifecycle.dispose();
            generation++;
            remaining = [];
            listReady = false;
            listeners.clear();
        }
    };
}
