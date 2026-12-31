import { createAdapterLifecycle } from '@/vue/adapters/lifecycle';
import { subscribeToRootScopeEvent } from '@/vue/adapters/rootScope';
import backend, {BACKEND_EVENTS} from '@backend';
export function createBlockedUsersController(options) {
    const lifecycle = createAdapterLifecycle();
    const loadCount = options.loadCount || 50;
    let loading = false;
    let canLoadMore = true;
    const add = (peerId, append) => {
        if (!options.list.has(peerId))
            options.list.add(peerId, append);
    };
    const onPeerBlock = (update) => {
        if (update.blockedMyStoriesFrom || lifecycle.disposed)
            return;
        if (update.blocked)
            add(update.peerId, false);
        else
            options.list.remove(update.peerId);
    };
    subscribeToRootScopeEvent(BACKEND_EVENTS.PEER_BLOCK, onPeerBlock, lifecycle, options.eventSource);
    const start = () => {
        options.peerIds.forEach((peerId) => add(peerId, true));
    };
    const block = (peerId) => {
        void options.toggleBlock(peerId, true);
    };
    const unblock = (peerId) => {
        void options.toggleBlock(peerId, false);
    };
    const loadMore = async() => {
        if (loading || !canLoadMore || lifecycle.disposed)
            return;
        loading = true;
        try {
            const result = await options.getBlocked(options.list.count(), loadCount);
            if (lifecycle.disposed)
                return;
            result.peerIds.forEach((peerId) => add(peerId, true));
            if (result.peerIds.length < loadCount || options.list.count() === result.count) {
                canLoadMore = false;
            }
        }
        finally {
            loading = false;
        }
    };
    return {
        start,
        block,
        unblock,
        loadMore,
        dispose() {
            lifecycle.dispose();
            canLoadMore = false;
        }
    };
}
