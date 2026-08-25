var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { createAdapterLifecycle } from '@/vue/adapters/lifecycle';
import { subscribeToRootScopeEvent } from '@/vue/adapters/rootScope';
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
    const onContactsUpdate = (userId) => __awaiter(this, void 0, void 0, function* () {
        if (currentQuery || !listReady) {
            yield open(currentQuery);
            return;
        }
        const isContact = yield options.isContact(userId);
        if (lifecycle.disposed || !listReady)
            return;
        const peerId = userId.toPeerId();
        if (isContact)
            options.list.add(peerId);
        else
            options.list.delete(peerId);
    });
    subscribeToRootScopeEvent('contacts_update', onContactsUpdate, lifecycle, options.eventSource);
    const open = (query) => __awaiter(this, void 0, void 0, function* () {
        const currentGeneration = ++generation;
        currentQuery = query || undefined;
        isLoading = true;
        error = undefined;
        notify();
        remaining = [];
        listReady = false;
        options.list.clear();
        try {
            const contacts = yield options.getContactsPeerIds(currentQuery, undefined, 'online');
            if (lifecycle.disposed || currentGeneration !== generation)
                return;
            options.list.create();
            listReady = true;
            remaining = contacts.slice();
            isEmpty = !contacts.length;
            hasLoaded = true;
            renderPage();
        }
        catch (loadError) {
            if (lifecycle.disposed || currentGeneration !== generation)
                return;
            error = loadError instanceof Error ? loadError : new Error('Could not load contacts');
            isEmpty = false;
        }
        finally {
            if (!lifecycle.disposed && currentGeneration === generation) {
                isLoading = false;
                notify();
            }
        }
    });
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
